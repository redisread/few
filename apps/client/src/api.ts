import {
  bootstrapSchema,
  createItemSchema,
  itemListSchema,
  itemResponseSchema,
} from "@palette/api/item-contracts";
import { assetSchema, createdSchema } from "@palette/api/responses";
import { z } from "zod";

const sessionSchema = z
  .object({
    user: z.object({ id: z.string().min(1), emailVerified: z.boolean() }),
  })
  .nullable();
const uuid = z.uuid();
const failureSchema = z.object({ message: z.string() });

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type Send = (path: string, init: RequestInit) => Promise<Response>;
type Input = {
  method?: "GET" | "POST" | "PUT";
  body?: BodyInit;
  type?: string;
  signal?: AbortSignal;
};

export function createClient(send: Send) {
  async function response(path: string, input: Input = {}) {
    const timeout = AbortSignal.timeout(input.type === "image/jpeg" ? 60_000 : 15_000);
    return send(path, {
      method: input.method ?? "GET",
      body: input.body,
      headers: input.type ? { "Content-Type": input.type } : undefined,
      signal: input.signal ? AbortSignal.any([input.signal, timeout]) : timeout,
      cache: "no-store",
      redirect: "error",
    });
  }

  async function expectOk(reply: Response) {
    if (reply.ok) return;
    const failure = failureSchema.safeParse(await reply.json().catch(() => null));
    throw new ApiError(reply.status, failure.success ? failure.data.message : "请求未完成");
  }

  async function json<T>(path: string, schema: z.ZodType<T>, input?: Input) {
    const reply = await response(path, input);
    await expectOk(reply);
    const parsed = schema.safeParse(await reply.json());
    if (!parsed.success) throw new ApiError(502, "服务返回的数据无法识别");
    return parsed.data;
  }

  const post = (body: unknown, signal?: AbortSignal): Input => ({
    method: "POST",
    body: JSON.stringify(body),
    type: "application/json",
    signal,
  });
  const imagePath = (id: string) => `/api/assets/${uuid.parse(id)}/content`;

  return {
    async session(signal?: AbortSignal) {
      const data = await json("/api/auth/get-session?disableCookieCache=true", sessionSchema, {
        signal,
      });
      if (data && !data.user.emailVerified) throw new ApiError(403, "请先验证邮箱");
      return data?.user ?? null;
    },
    async signIn(email: string, password: string, signal?: AbortSignal) {
      const reply = await response(
        "/api/auth/sign-in/email",
        post(
          {
            email: email.trim(),
            password,
            rememberMe: true,
          },
          signal,
        ),
      );
      await expectOk(reply);
      await reply.body?.cancel();
    },
    async signOut(signal?: AbortSignal) {
      const reply = await response("/api/auth/sign-out", post({}, signal));
      await expectOk(reply);
      await reply.body?.cancel();
    },
    bootstrap(signal: AbortSignal) {
      return json("/api/bootstrap", bootstrapSchema, post({}, signal));
    },
    list(cursor: string | null, signal?: AbortSignal) {
      const query = new URLSearchParams({ limit: "30" });
      if (cursor) query.set("cursor", cursor);
      return json(`/api/items?${query}`, itemListSchema, { signal });
    },
    async detail(id: string, signal?: AbortSignal) {
      return (await json(`/api/items/${uuid.parse(id)}`, itemResponseSchema, { signal })).item;
    },
    createItem(revision: number, item: unknown, signal?: AbortSignal) {
      const data = createItemSchema.parse({ revision, item });
      return json("/api/items", createdSchema, post(data, signal));
    },
    async allocateAsset(signal: AbortSignal) {
      return (await json("/api/assets", assetSchema, post({}, signal))).id;
    },
    async uploadAsset(id: string, bytes: Uint8Array, signal: AbortSignal) {
      const asset = await json(imagePath(id), assetSchema, {
        method: "PUT",
        type: "image/jpeg",
        body: bytes,
        signal,
      });
      if (asset.id !== id) throw new ApiError(502, "图片上传结果无法确认");
      return asset.id;
    },
    async hasAsset(id: string, signal: AbortSignal) {
      const reply = await response(imagePath(id), { signal });
      if (reply.status === 404) {
        await reply.body?.cancel();
        return false;
      }
      await expectOk(reply);
      await reply.body?.cancel();
      return true;
    },
    async image(id: string, signal: AbortSignal) {
      const reply = await response(imagePath(id), { signal });
      await expectOk(reply);
      const blob = await reply.blob();
      if (!["image/jpeg", "image/png", "image/webp"].includes(blob.type)) {
        throw new ApiError(502, "图片格式不受支持");
      }
      return blob;
    },
  };
}
export type Client = ReturnType<typeof createClient>;
