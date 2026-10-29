import { betterAuth } from "better-auth";
import { authOptions } from "./apps/web/src/server/auth-options";

// CLI 通过 --adapter drizzle --dialect sqlite 生成 schema，不连接生产数据库。
export const auth = betterAuth(authOptions);
