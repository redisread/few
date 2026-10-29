import type { SQL } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { SQLiteSyncDialect } from "drizzle-orm/sqlite-core";
import * as authSchema from "./schema/auth";

const dialect = new SQLiteSyncDialect();

// 生产 D1 和 workerd 本地 D1 使用相同绑定契约，环境负责提供隔离的实例。
export function connectAuthDatabase(binding: D1Database) {
  return drizzle(binding, { schema: authSchema });
}
export function prepared(db: D1Database, query: SQL): D1PreparedStatement {
  const compiled = dialect.sqlToQuery(query);
  return db.prepare(compiled.sql).bind(...compiled.params);
}
