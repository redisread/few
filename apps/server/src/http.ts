import type { Context } from "hono";
import type { z } from "zod";
export type SessionUser = {
  id: string;
  name: string;
  email: string;
};
export type AppEnv = {
  Bindings: Env;
  Variables: { userId: string; user: SessionUser; requestId: string };
};
export class HttpError extends Error {
  constructor(
    public readonly status: 400 | 403 | 404 | 409 | 413 | 422 | 429 | 500,
    message: string,
  ) {
    super(message);
  }
}
export async function readJson<T extends z.ZodType>(
  c: Context<AppEnv>,
  schema: T,
): Promise<z.infer<T>> {
  let input: unknown;
  try {
    input = await c.req.json();
  } catch {
    throw new HttpError(422, "请求内容不是有效的 JSON");
  }
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    throw new HttpError(422, parsed.error.issues[0]?.message ?? "请检查填写内容");
  return parsed.data;
}
