import { z } from "zod";
export const profileSchema = z.strictObject({
  name: z.string().trim().min(1, "请填写显示名称").max(100, "显示名称最多100字"),
});
