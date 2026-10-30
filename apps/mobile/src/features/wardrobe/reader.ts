import { bootstrapSchema, itemListSchema, itemResponseSchema } from "@palette/api/item-contracts";
import { z } from "zod";

import { createApi, ApiError as WardrobeReadError } from "../../data/api.ts";

export { ApiError as WardrobeReadError } from "../../data/api.ts";
export function createWardrobeReader(options: {
  baseURL: string;
  getCookie: () => Promise<string>;
  fetch?: typeof fetch;
}) {
  const api = createApi(options);
  const read = <T>(path: string, schema: z.ZodType<T>, signal: AbortSignal) =>
    api.request(path, schema, { signal });
  return {
    list(query: string, cursor: string | null, signal: AbortSignal, filters = "") {
      const params = new URLSearchParams({ limit: "30" });
      for (const [key, value] of new URLSearchParams(filters)) {
        if (["category", "type", "season", "scene"].includes(key) && value) params.set(key, value);
      }
      if (query) params.set("q", query);
      if (cursor) params.set("cursor", cursor);
      return read(`/api/items?${params}`, itemListSchema, signal);
    },
    async detail(id: string, signal: AbortSignal) {
      if (!z.uuid().safeParse(id).success) throw new WardrobeReadError("衣物地址无效", 404);
      return (await read(`/api/items/${id}`, itemResponseSchema, signal)).item;
    },
    scenes(signal: AbortSignal) {
      return read("/api/scenes", bootstrapSchema, signal);
    },
    imageURL(id: string, ownerId: string) {
      z.uuid().parse(id);
      return `${options.baseURL}/api/assets/${id}/content?viewer=${encodeURIComponent(ownerId)}`;
    },
  };
}
export type WardrobeReader = ReturnType<typeof createWardrobeReader>;
