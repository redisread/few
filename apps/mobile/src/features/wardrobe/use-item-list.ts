import { useFocusEffect } from "expo-router";
import { useCallback, useReducer, useRef } from "react";
import { useWardrobeAccess } from "./access";
import { initialListState, reduceList } from "./list-state";
import { WardrobeReadError } from "./reader";

export function useItemList(query: string, filters = "") {
  const identity = JSON.stringify([query, filters]);
  const { reader, refreshAuth } = useWardrobeAccess();
  const [state, dispatch] = useReducer(reduceList, initialListState);
  const active = useRef<AbortController | null>(null);
  const sequence = useRef(0);
  const load = useCallback(
    async (cursor: string | null, refreshing = false) => {
      active.current?.abort();
      const controller = new AbortController();
      active.current = controller;
      const id = ++sequence.current;
      dispatch({ type: "start", id, query: identity, append: !!cursor, refreshing });
      try {
        const data = await reader.list(query, cursor, controller.signal, filters);
        if (!controller.signal.aborted) dispatch({ type: "success", id, data, append: !!cursor });
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof WardrobeReadError && [401, 403].includes(error.status)) refreshAuth();
        dispatch({
          type: "failure",
          id,
          message: error instanceof WardrobeReadError ? error.message : "网络连接中断，请重试。",
        });
      }
    },
    [query, filters, identity, reader, refreshAuth],
  );
  useFocusEffect(
    useCallback(() => {
      void load(null);
      return () => active.current?.abort();
    }, [load]),
  );
  return {
    ...state,
    data: state.query === identity ? state.data : null,
    refresh: () => {
      void load(null);
    },
    pullToRefresh: () => {
      void load(null, true);
    },
    more: () => {
      if (!state.busy && state.data?.nextCursor) void load(state.data.nextCursor);
    },
  };
}
