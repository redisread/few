import { user } from "@palette/db/schema/auth";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
export const demoState = sqliteTable("demo_state", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "restrict" }),
  resetBoundary: integer("reset_boundary").notNull().default(-1),
  resetToken: text("reset_token"),
});
