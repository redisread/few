import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { Button } from "../../components/ui/button";
import { type ApiClient, createApi } from "../../data/api";
import { authClient, authConfig } from "../auth/client";
import { createWardrobeReader, type WardrobeReader } from "./reader";

type Access = {
  api: ApiClient;
  ownerId: string;
  cookie: string;
  reader: WardrobeReader;
  refreshAuth: () => void;
};
const AccessContext = createContext<Access | null>(null);
export function WardrobeAccess({ children }: { children: ReactNode }) {
  const session = authClient.useSession();
  const refetch = useRef(session.refetch);
  refetch.current = session.refetch;
  const refreshAuth = useCallback(() => {
    void refetch.current();
  }, []);
  const [cookie, setCookie] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const ownerId = session.data?.user.id ?? "";
  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt 是用户主动重试的触发信号。
  useEffect(() => {
    let active = true;
    setCookie(null);
    setError(false);
    void authClient
      .getCookie()
      .then((value) => {
        if (!active) return;
        if (!value) {
          setError(true);
          refreshAuth();
          return;
        }
        setCookie(value);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [ownerId, attempt, refreshAuth]);
  const reader = useMemo(
    () =>
      createWardrobeReader({
        baseURL: authConfig.baseURL,
        getCookie: () => authClient.getCookie(),
      }),
    [],
  );
  const api = useMemo(
    () => createApi({ baseURL: authConfig.baseURL, getCookie: () => authClient.getCookie() }),
    [],
  );
  const access = useMemo(
    () => ({ api, ownerId, cookie: cookie ?? "", reader, refreshAuth }),
    [api, ownerId, cookie, reader, refreshAuth],
  );
  if (error)
    return (
      <View style={{ padding: 24, gap: 16 }}>
        <Text>无法读取本机登录凭据，请重试。</Text>
        <Button label="重试" onPress={() => setAttempt((value) => value + 1)} />
      </View>
    );
  if (cookie === null) return <ActivityIndicator accessibilityLabel="正在打开衣橱" />;
  return <AccessContext.Provider value={access}>{children}</AccessContext.Provider>;
}
export function useWardrobeAccess() {
  const value = useContext(AccessContext);
  if (!value) throw new Error("WardrobeAccess is required");
  return value;
}
