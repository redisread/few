import { expectedOwnerHeader, wardrobeJsonLimit } from "@few/api/http";
import {
  bootstrapSchema,
  createItemSchema,
  type ItemQuery,
  itemListSchema,
  outfitCandidateResponseSchema,
  revisionInputSchema,
  sceneInputSchema,
} from "@few/api/item-contracts";
import { type ClearanceInput, clearanceSchema, deleteItemSchema } from "@few/api/lifecycle";
import {
  favoriteSchema,
  type outfitQuerySchema,
  saveOutfitSchema,
} from "@few/api/outfit-contracts";
import { profileSchema } from "@few/api/profile";
import {
  assetSchema,
  clearancePageSchema,
  createdSchema,
  impactSchema,
  mutationSchema,
  outfitResponseSchema,
  outfitsSchema,
  restoreSchema,
  statsSchema,
  trashBatchesSchema,
} from "@few/api/responses";
import { type StatsQuery, statsQuerySchema } from "@few/api/stats";
import {
  type TypeResolution,
  typeChangePlanSchema,
  typeChangeQuerySchema,
  updateItemSchema,
} from "@few/api/type-changes";
import { z } from "zod";
import { loadCachedImage } from "./image-cache.ts";

const sessionSchema = z
  .object({
    user: z.object({ id: z.string().min(1), emailVerified: z.boolean() }),
  })
  .nullable();
const profileResponseSchema = z.object({
  user: z.object({ name: z.string(), email: z.email() }),
  isDemo: z.boolean(),
});
const uuid = z.uuid();
const verificationCallback = "/login?verified=1";
const failureSchema = z.object({ message: z.string(), code: z.string().optional() });

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export type RestoreKind = "item" | "outfit" | "batch";
export type OutfitFilter = z.infer<typeof outfitQuerySchema>["filter"];

type Send = (path: string, init: RequestInit) => Promise<Response>;
type Input = {
  method?: "GET" | "POST" | "PUT" | "PATCH";
  body?: BodyInit;
  type?: string;
  signal?: AbortSignal;
};

export function createClient(send: Send, expectedOwner?: string) {
  async function response(path: string, input: Input = {}) {
    const timeout = AbortSignal.timeout(input.type?.startsWith("image/") ? 60_000 : 15_000);
    const headers = new Headers();
    if (input.type) headers.set("Content-Type", input.type);
    if (expectedOwner) headers.set(expectedOwnerHeader, expectedOwner);
    return send(path, {
      method: input.method ?? "GET",
      body: input.body,
      headers,
      signal: input.signal ? AbortSignal.any([input.signal, timeout]) : timeout,
      cache: "no-store",
      redirect: "error",
    });
  }

  async function expectOk(reply: Response) {
    if (reply.ok) return;
    const failure = failureSchema.safeParse(await reply.json().catch(() => null));
    throw new ApiError(
      reply.status,
      failure.success ? failure.data.message : "请求未完成",
      failure.success ? failure.data.code : undefined,
    );
  }

  async function json<T>(path: string, schema: z.ZodType<T>, input?: Input) {
    const reply = await response(path, input);
    await expectOk(reply);
    const parsed = schema.safeParse(await reply.json());
    if (!parsed.success) throw new ApiError(502, "服务返回的数据无法识别");
    return parsed.data;
  }

  const post = (body: unknown, signal?: AbortSignal, method: "POST" | "PATCH" = "POST"): Input => ({
    method,
    body: JSON.stringify(body),
    type: "application/json",
    signal,
  });
  const imagePath = (id: string) => `/api/assets/${uuid.parse(id)}/content`;

  async function detail(id: string, signal?: AbortSignal) {
    return (await json(`/api/items/${uuid.parse(id)}`, outfitCandidateResponseSchema, { signal }))
      .item;
  }

  return {
    async session(signal?: AbortSignal) {
      const data = await json("/api/auth/get-session?disableCookieCache=true", sessionSchema, {
        signal,
      });
      if (data && !data.user.emailVerified) throw new ApiError(403, "请先验证邮箱");
      return data?.user ?? null;
    },
    async signUp(email: string, password: string, signal?: AbortSignal) {
      const reply = await response(
        "/api/auth/sign-up/email",
        post(
          { email: email.trim(), password, name: "Few 用户", callbackURL: verificationCallback },
          signal,
        ),
      );
      await expectOk(reply);
      await reply.body?.cancel();
    },
    async resendVerification(email: string, signal?: AbortSignal) {
      const reply = await response(
        "/api/auth/send-verification-email",
        post({ email: email.trim(), callbackURL: verificationCallback }, signal),
      );
      await expectOk(reply);
      await reply.body?.cancel();
    },
    async requestPasswordReset(email: string, signal?: AbortSignal) {
      const reply = await response(
        "/api/auth/request-password-reset",
        post({ email: email.trim(), redirectTo: "/reset-password" }, signal),
      );
      await expectOk(reply);
      await reply.body?.cancel();
    },
    async signIn(email: string, password: string, signal?: AbortSignal) {
      const reply = await response(
        "/api/auth/sign-in/email",
        post(
          {
            email: email.trim(),
            password,
            rememberMe: true,
            callbackURL: verificationCallback,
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
    profile(signal?: AbortSignal) {
      return json("/api/me", profileResponseSchema, { signal });
    },
    async updateProfile(name: string, signal?: AbortSignal) {
      const input = profileSchema.parse({ name });
      const reply = await response("/api/auth/update-user", post(input, signal));
      await expectOk(reply);
      await reply.body?.cancel();
    },
    stats(signal?: AbortSignal, filter: StatsQuery = {}) {
      const { from, to } = statsQuerySchema.parse(filter);
      const query = new URLSearchParams();
      if (from) query.set("from", from);
      if (to) query.set("to", to);
      return json(query.size ? `/api/stats?${query}` : "/api/stats", statsSchema, { signal });
    },
    bootstrap(signal: AbortSignal) {
      return json("/api/bootstrap", bootstrapSchema, post({}, signal));
    },
    list(
      cursor: string | null,
      signal?: AbortSignal,
      { limit = 30, ...filters }: Partial<Omit<ItemQuery, "cursor">> = {},
    ) {
      const query = new URLSearchParams({ limit: String(limit) });
      if (cursor) query.set("cursor", cursor);
      for (const [name, value] of Object.entries(filters)) {
        if (value !== undefined && value !== "") query.set(name, String(value));
      }
      return json(`/api/items?${query}`, itemListSchema, { signal });
    },
    detail,
    outfitCandidate: detail,
    createItem(revision: number, item: unknown, signal?: AbortSignal) {
      const data = createItemSchema.parse({ revision, item });
      return json("/api/items", createdSchema, post(data, signal));
    },
    scenes(signal?: AbortSignal) {
      return json("/api/scenes", bootstrapSchema, { signal });
    },
    async createScene(revision: number, name: string, signal?: AbortSignal) {
      const input = sceneInputSchema.parse({ revision, name });
      return json("/api/scenes", createdSchema, post(input, signal));
    },
    async previewItemType(id: string, typeId: string, signal?: AbortSignal) {
      const filter = typeChangeQuerySchema.parse({ typeId });
      const query = new URLSearchParams(filter);
      const plan = await json(
        `/api/items/${uuid.parse(id)}/type-change?${query}`,
        typeChangePlanSchema,
        { signal },
      );
      if (plan.itemId !== id || plan.typeId !== filter.typeId)
        throw new ApiError(502, "类型影响与当前衣物不一致");
      return plan;
    },
    async updateItem(
      id: string,
      revision: number,
      item: unknown,
      resolutions?: TypeResolution[],
      signal?: AbortSignal,
    ) {
      const parsed = updateItemSchema.safeParse({ revision, item, resolutions });
      const itemId = uuid.safeParse(id);
      if (!parsed.success || !itemId.success) {
        throw new ApiError(422, "修改内容未通过校验，已保留你的输入");
      }
      const body = JSON.stringify(parsed.data);
      if (new TextEncoder().encode(body).byteLength > wardrobeJsonLimit) {
        throw new ApiError(413, "修改内容过大，已保留你的输入");
      }
      const updated = await json(`/api/items/${itemId.data}`, createdSchema, {
        method: "PATCH",
        body,
        type: "application/json",
        signal,
      });
      if (updated.id !== id) throw new ApiError(502, "保存结果与当前衣物不一致");
      return updated;
    },

    itemImpact(id: string, signal?: AbortSignal) {
      return json(`/api/items/${uuid.parse(id)}/impact`, impactSchema, { signal });
    },
    clearItem(id: string, input: ClearanceInput, signal?: AbortSignal) {
      return json(
        `/api/items/${uuid.parse(id)}/clearance`,
        mutationSchema,
        post(clearanceSchema.parse(input), signal),
      );
    },
    restoreClearance(id: string, revision: number, signal?: AbortSignal) {
      return json(
        `/api/items/${uuid.parse(id)}/clearance/restore`,
        mutationSchema,
        post(revisionInputSchema.parse({ revision }), signal),
      );
    },
    deleteItem(id: string, revision: number, cascade: boolean, signal?: AbortSignal) {
      return json(
        `/api/items/${uuid.parse(id)}/delete`,
        mutationSchema,
        post(deleteItemSchema.parse({ revision, cascade }), signal),
      );
    },
    currentClearance(itemId: string, signal?: AbortSignal) {
      const query = new URLSearchParams({ scope: "current", itemId: uuid.parse(itemId) });
      return json(`/api/clearances?${query}`, clearancePageSchema, { signal });
    },
    clearances(scope: "current" | "all", cursor: string | null, signal?: AbortSignal) {
      const query = new URLSearchParams({ scope });
      if (cursor) query.set("cursor", cursor);
      return json(`/api/clearances?${query}`, clearancePageSchema, { signal });
    },
    trashBatches(cursor: string | null, signal?: AbortSignal) {
      const query = new URLSearchParams();
      if (cursor) query.set("cursor", cursor);
      return json(`/api/trash/batches?${query}`, trashBatchesSchema, { signal });
    },
    restorePreview(kind: RestoreKind, id: string, signal?: AbortSignal) {
      return json(`/api/trash/${kind}/${uuid.parse(id)}/preview`, restoreSchema, { signal });
    },
    restoreTrash(kind: RestoreKind, id: string, revision: number, signal?: AbortSignal) {
      return json(
        `/api/trash/${kind}/${uuid.parse(id)}/restore`,
        restoreSchema,
        post(revisionInputSchema.parse({ revision }), signal),
      );
    },
    outfits(filter: OutfitFilter, cursor: string | null, signal?: AbortSignal, limit = 8) {
      const query = new URLSearchParams({ filter, limit: String(limit) });
      if (cursor) query.set("cursor", cursor);
      return json(`/api/outfits?${query}`, outfitsSchema, { signal });
    },
    async outfit(id: string, signal?: AbortSignal) {
      return (await json(`/api/outfits/${uuid.parse(id)}`, outfitResponseSchema, { signal }))
        .outfit;
    },
    setOutfitFavorite(id: string, revision: number, favorite: boolean, signal?: AbortSignal) {
      return json(
        `/api/outfits/${uuid.parse(id)}/favorite`,
        createdSchema,
        post(favoriteSchema.parse({ revision, favorite }), signal),
      );
    },
    copyOutfit(id: string, revision: number, signal?: AbortSignal) {
      return json(
        `/api/outfits/${uuid.parse(id)}/copy`,
        createdSchema,
        post(revisionInputSchema.parse({ revision }), signal),
      );
    },
    deleteOutfit(id: string, revision: number, signal?: AbortSignal) {
      return json(
        `/api/outfits/${uuid.parse(id)}/delete`,
        mutationSchema,
        post(revisionInputSchema.parse({ revision }), signal),
      );
    },
    saveOutfit(id: string | null, revision: number, outfit: unknown, signal?: AbortSignal) {
      const data = saveOutfitSchema.parse({ revision, outfit });
      return json(
        id ? `/api/outfits/${uuid.parse(id)}` : "/api/outfits",
        createdSchema,
        post(data, signal, id ? "PATCH" : "POST"),
      );
    },
    async allocateAsset(signal: AbortSignal) {
      return (await json("/api/assets", assetSchema, post({}, signal))).id;
    },
    async uploadAsset(
      id: string,
      bytes: Uint8Array,
      signal: AbortSignal,
      contentType: "image/jpeg" | "image/png" | "image/webp" = "image/jpeg",
    ) {
      const asset = await json(imagePath(id), assetSchema, {
        method: "PUT",
        type: contentType,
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
      const imageId = uuid.parse(id);
      return loadCachedImage(
        send,
        expectedOwner ?? "session",
        imageId,
        signal,
        async (requestSignal) => {
          const reply = await response(imagePath(imageId), { signal: requestSignal });
          await expectOk(reply);
          const blob = await reply.blob();
          const contentType = (blob.type || reply.headers.get("content-type") || "")
            .split(";", 1)[0]
            .trim()
            .toLowerCase();
          if (!["image/jpeg", "image/png", "image/webp"].includes(contentType)) {
            throw new ApiError(502, "图片格式不受支持");
          }
          return blob;
        },
      );
    },
  };
}
export type Client = ReturnType<typeof createClient>;
