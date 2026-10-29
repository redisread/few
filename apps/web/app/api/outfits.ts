import { revisionInputSchema } from "@palette/api/item-contracts";
import { favoriteSchema, outfitQuerySchema, saveOutfitSchema } from "@palette/api/outfit-contracts";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { type AppEnv, HttpError, readJson } from "../../src/server/http";
import { requireUser } from "../../src/server/middleware/require-user";
import { deleteOutfit } from "../../src/server/services/deletions";
import { getOutfit, listOutfits } from "../../src/server/services/outfit-read";
import { copyOutfit, saveOutfit, setOutfitFavorite } from "../../src/server/services/outfits";
export const outfitsApi = new Hono<AppEnv>();
outfitsApi.use(
  "*",
  requireUser,
  bodyLimit({
    maxSize: 32 * 1024,
    onError: (c) => c.json({ message: "请求内容过大", requestId: c.get("requestId") }, 413),
  }),
);
outfitsApi.get("/", async (c) => {
  const query = outfitQuerySchema.safeParse(c.req.query());
  if (!query.success) throw new HttpError(422, "筛选条件无效");
  return c.json({
    ...(await listOutfits(c.env.DB, c.get("userId"), query.data)),
    requestId: c.get("requestId"),
  });
});
outfitsApi.get("/:id", async (c) => {
  const outfit = await getOutfit(c.env.DB, c.get("userId"), c.req.param("id"));
  if (!outfit) throw new HttpError(404, "穿搭不存在");
  return c.json({ outfit, requestId: c.get("requestId") });
});
outfitsApi.post("/", async (c) => {
  const body = await readJson(c, saveOutfitSchema);
  return c.json(
    {
      ...(await saveOutfit(c.env.DB, c.get("userId"), body.revision, body.outfit)),
      requestId: c.get("requestId"),
    },
    201,
  );
});
outfitsApi.patch("/:id", async (c) => {
  const body = await readJson(c, saveOutfitSchema);
  return c.json({
    ...(await saveOutfit(c.env.DB, c.get("userId"), body.revision, body.outfit, c.req.param("id"))),
    requestId: c.get("requestId"),
  });
});
outfitsApi.post("/:id/copy", async (c) => {
  const body = await readJson(c, revisionInputSchema);
  return c.json(
    {
      ...(await copyOutfit(c.env.DB, c.get("userId"), c.req.param("id"), body.revision)),
      requestId: c.get("requestId"),
    },
    201,
  );
});
outfitsApi.post("/:id/favorite", async (c) => {
  const body = await readJson(c, favoriteSchema);
  return c.json({
    ...(await setOutfitFavorite(
      c.env.DB,
      c.get("userId"),
      c.req.param("id"),
      body.revision,
      body.favorite,
    )),
    requestId: c.get("requestId"),
  });
});

outfitsApi.post("/:id/delete", async (c) => {
  const input = await readJson(c, revisionInputSchema);
  return c.json({
    ...(await deleteOutfit(c.env.DB, c.get("userId"), c.req.param("id"), input.revision)),
    requestId: c.get("requestId"),
  });
});
