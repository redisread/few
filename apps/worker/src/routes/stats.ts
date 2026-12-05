import { statsQuerySchema } from "@palette/api/stats";
import { Hono } from "hono";
import { type AppEnv, HttpError } from "../http";
import { requireUser } from "../middleware/require-user";
import { readStats } from "../services/stats";
export const statsApi = new Hono<AppEnv>();
statsApi.use("*", requireUser);
statsApi.get("/", async (c) => {
  const query = statsQuerySchema.safeParse(c.req.query());
  if (!query.success) throw new HttpError(422, "日期筛选无效，请检查起止日期");
  return c.json({
    ...(await readStats(c.env.DB, c.get("userId"), query.data)),
    requestId: c.get("requestId"),
  });
});
