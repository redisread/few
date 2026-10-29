import { useEffect, useRef, useState } from "react";
import {
  type LoaderFunctionArgs,
  RouterContextProvider,
  useLocation,
  useNavigate,
} from "react-router";
import { apiGeneration } from "../lib/http";

// 后台读取不触发路由错误边界；网络失败保留最近一次可用列表。
export function useCollectionData<T>(initial: T, loader: (args: LoaderFunctionArgs) => Promise<T>) {
  const location = useLocation();
  const navigate = useNavigate();
  const [snapshot, setSnapshot] = useState({ source: initial, value: initial });
  const [error, setError] = useState(false);
  const refreshRef = useRef<() => void>(() => {});
  useEffect(() => {
    let active = true;
    let controller: AbortController | null = null;
    let updated = Date.now();
    async function refresh(force = false) {
      if (
        controller ||
        document.visibilityState === "hidden" ||
        (!force && Date.now() - updated < 30_000)
      )
        return;
      controller = new AbortController();
      const generation = apiGeneration();
      try {
        const value = await loader({
          request: new Request(new URL(location.search || "?", window.location.href), {
            signal: controller.signal,
          }),
          url: new URL(location.search || "?", window.location.href),
          pattern: "/",
          params: {},
          context: new RouterContextProvider(),
        });
        if (active && generation === apiGeneration()) {
          setSnapshot({ source: initial, value });
          setError(false);
          updated = Date.now();
        }
      } catch (cause) {
        if (active && cause instanceof Response && cause.headers.has("Location")) {
          navigate(cause.headers.get("Location") ?? "/login", { replace: true });
        } else if (active) setError(true);
      } finally {
        controller = null;
      }
    }
    const onFocus = () => {
      void refresh();
    };
    refreshRef.current = () => {
      void refresh(true);
    };
    const timer = setInterval(onFocus, 30_000);
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      controller?.abort();
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [initial, loader, location.search, navigate]);
  return {
    data: snapshot.source === initial ? snapshot.value : initial,
    error,
    refresh: () => refreshRef.current(),
  };
}
export function CollectionRefreshNotice({
  error,
  refresh,
}: {
  error: boolean;
  refresh: () => void;
}) {
  return error ? (
    <p className="text-sm text-muted-foreground" role="status">
      暂时无法更新，已保留当前内容。
      <button type="button" className="text-link ml-2" onClick={refresh}>
        重试
      </button>
    </p>
  ) : null;
}
