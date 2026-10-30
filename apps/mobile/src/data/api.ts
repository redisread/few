import { z } from "zod";
export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
export function createApi(options: {
  baseURL: string;
  getCookie: () => Promise<string>;
  fetch?: typeof fetch;
}) {
  const fetcher = options.fetch ?? fetch;
  async function request<T>(
    path: string,
    schema: z.ZodType<T>,
    input: {
      method?: "GET" | "POST" | "PATCH" | "PUT";
      body?: unknown;
      signal?: AbortSignal;
      bytes?: Uint8Array;
    } = {},
  ): Promise<T> {
    if (!path.startsWith("/api/") || path.includes("\\") || path.includes(".."))
      throw new ApiError("请求地址无效", 400);
    input.signal?.throwIfAborted();
    const cookie = await options.getCookie();
    input.signal?.throwIfAborted();
    if (!cookie) throw new ApiError("登录已失效，请重新登录", 401);
    const method = input.method ?? "GET";
    const headers: Record<string, string> = { Cookie: cookie };
    if (method !== "GET") {
      headers.Origin = new URL(options.baseURL).origin;
      headers["Content-Type"] = input.bytes ? "image/jpeg" : "application/json";
    }
    const timeout = AbortSignal.timeout(input.bytes ? 60_000 : 15_000);
    const response = await fetcher(`${options.baseURL}${path}`, {
      method,
      headers,
      credentials: "omit",
      body: input.bytes
        ? new Uint8Array(input.bytes).buffer
        : input.body === undefined
          ? undefined
          : JSON.stringify(input.body),
      signal: input.signal ? AbortSignal.any([input.signal, timeout]) : timeout,
    });
    const json: unknown = await response.json().catch(() => null);
    input.signal?.throwIfAborted();
    if (!response.ok) {
      const error = z.object({ message: z.string() }).safeParse(json);
      throw new ApiError(
        error.success
          ? error.data.message
          : response.status === 401
            ? "登录已失效，请重新登录"
            : "请求未完成，请稍后重试",
        response.status,
      );
    }
    const result = schema.safeParse(json);
    if (!result.success) throw new ApiError("服务返回的数据格式不正确，请稍后重试", 502);
    return result.data;
  }
  return { request };
}
export type ApiClient = ReturnType<typeof createApi>;
export const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : "连接中断，操作结果尚未确认。请刷新检查后再试。";
