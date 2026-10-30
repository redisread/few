import { bootstrapSchema, itemListSchema, itemResponseSchema } from "@palette/api/item-contracts";
import { z } from "zod";

export class WardrobeReadError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
export function createWardrobeReader(options: {
  baseURL: string;
  getCookie: () => Promise<string>;
  fetch?: typeof fetch;
}) {
  const fetcher = options.fetch ?? fetch;
  async function read<T>(path: string, schema: z.ZodType<T>, signal: AbortSignal): Promise<T> {
    const cookie = await options.getCookie();
    signal.throwIfAborted();
    if (!cookie) throw new WardrobeReadError("登录已失效，请重新登录", 401);
    const response = await fetcher(`${options.baseURL}${path}`, {
      credentials: "omit",
      headers: { Cookie: cookie },
      signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
    });
    if (!response.ok)
      throw new WardrobeReadError(
        response.status === 401 || response.status === 403
          ? "请重新确认登录状态"
          : response.status === 404
            ? "这件衣物已不存在或不属于当前账号"
            : "暂时无法读取，请稍后重试",
        response.status,
      );
    const parsed = schema.safeParse(await response.json());
    if (!parsed.success) throw new WardrobeReadError("服务返回的数据格式不正确，请稍后重试", 502);
    return parsed.data;
  }
  return {
    list(query: string, cursor: string | null, signal: AbortSignal) {
      const params = new URLSearchParams({ limit: "30" });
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
