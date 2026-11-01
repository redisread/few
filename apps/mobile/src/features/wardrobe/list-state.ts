import type { ItemList } from "@palette/api/item-contracts";
export type ListState = {
  id: number;
  query: string;
  data: ItemList | null;
  busy: boolean;
  appending: boolean;
  refreshing: boolean;
  error: string;
};
export const initialListState: ListState = {
  id: 0,
  query: "",
  data: null,
  busy: true,
  appending: false,
  refreshing: false,
  error: "",
};
type Action =
  | { type: "start"; id: number; query: string; append: boolean; refreshing?: boolean }
  | { type: "success"; id: number; data: ItemList; append: boolean }
  | { type: "failure"; id: number; message: string };
export function reduceList(state: ListState, action: Action): ListState {
  if (action.type === "start")
    return {
      ...state,
      id: action.id,
      query: action.query,
      busy: true,
      appending: action.append,
      refreshing: !action.append && (action.refreshing ?? false),
      error: "",
      data: state.query === action.query ? state.data : null,
    };
  if (action.id !== state.id) return state;
  if (action.type === "failure")
    return { ...state, busy: false, appending: false, refreshing: false, error: action.message };
  if (action.append && state.data && state.data.revision !== action.data.revision)
    return {
      ...state,
      busy: false,
      appending: false,
      refreshing: false,
      error: "衣橱已发生变化，请下拉刷新后再加载更多。",
    };
  const items =
    action.append && state.data
      ? [
          ...new Map(
            [...state.data.items, ...action.data.items].map((item) => [item.id, item]),
          ).values(),
        ]
      : action.data.items;
  return {
    ...state,
    busy: false,
    appending: false,
    refreshing: false,
    error: "",
    data: { ...action.data, items },
  };
}
