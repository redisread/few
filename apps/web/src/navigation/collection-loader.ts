import type { LoaderFunctionArgs, ShouldRevalidateFunctionArgs } from "react-router";
import { apiGeneration } from "../lib/http";

export function collectionLoader<T>(
  load: (args: LoaderFunctionArgs) => Promise<T>,
  ignoreSearch = false,
) {
  let loadedGeneration = -1;
  return {
    loader: async (args: LoaderFunctionArgs) => {
      const generation = apiGeneration();
      const value = await load(args);
      loadedGeneration = generation;
      return value;
    },
    shouldRevalidate: ({
      currentUrl,
      nextUrl,
      defaultShouldRevalidate,
    }: ShouldRevalidateFunctionArgs) => {
      if (loadedGeneration !== apiGeneration()) return true;
      if (currentUrl.search !== nextUrl.search) return !ignoreSearch;
      // 显式重新验证保持可用；仅跳过未修改数据的子路由导航。
      return currentUrl.pathname === nextUrl.pathname && defaultShouldRevalidate;
    },
  };
}
