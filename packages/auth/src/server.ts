export { expo as expoAuthentication } from "@better-auth/expo";

import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { connectAuthDatabase } from "@palette/db/connection";
import * as schema from "@palette/db/schema/auth";
import { type BetterAuthOptions, betterAuth } from "better-auth";

export function createAuthentication(
  binding: D1Database,
  options: Omit<BetterAuthOptions, "database">,
) {
  return betterAuth({
    ...options,
    database: drizzleAdapter(connectAuthDatabase(binding), {
      provider: "sqlite",
      schema,
      transaction: false,
    }),
  });
}
// 本地真实认证配合隔离 D1；同样执行密码、验证与会话规则，不模拟登录成功。
export const createLocalAuthentication = createAuthentication;
