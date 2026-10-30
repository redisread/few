import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import type { z } from "zod";
import { useWardrobeAccess } from "../features/wardrobe/access";
import { ApiError, errorMessage } from "./api";
export function useResource<T>(path: string, schema: z.ZodType<T>) {
  const { api, refreshAuth } = useWardrobeAccess();
  const [state, setState] = useState<{
    path: string;
    data: T | null;
    error: string;
    loading: boolean;
  }>({ path, data: null, error: "", loading: true });
  const active = useRef<AbortController | null>(null);
  const reload = useCallback(() => {
    active.current?.abort();
    const c = new AbortController();
    active.current = c;
    setState((s) => ({ path, data: s.path === path ? s.data : null, error: "", loading: true }));
    void api
      .request(path, schema, { signal: c.signal })
      .then((data) => {
        if (!c.signal.aborted) setState({ path, data, error: "", loading: false });
      })
      .catch((e) => {
        if (c.signal.aborted) return;
        if (e instanceof ApiError && e.status === 401) refreshAuth();
        setState((s) => ({ ...s, loading: false, error: errorMessage(e) }));
      });
  }, [api, path, schema, refreshAuth]);
  useFocusEffect(
    useCallback(() => {
      reload();
      return () => active.current?.abort();
    }, [reload]),
  );
  return { ...state, data: state.path === path ? state.data : null, reload };
}
