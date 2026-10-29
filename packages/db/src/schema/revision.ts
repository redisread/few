import { user } from "@palette/db/schema/auth";
import { sql } from "drizzle-orm";
import { check, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const wardrobeRevisions = sqliteTable(
  "wardrobe_revisions",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, { onDelete: "restrict" }),
    revision: integer("revision").notNull().default(0),
    lastMutationToken: text("last_mutation_token"),
  },
  (table) => [check("revision_nonnegative", sql`${table.revision} >= 0`)],
);
