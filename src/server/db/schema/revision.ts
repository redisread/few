import { sql } from "drizzle-orm";
import { check, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { user } from "./auth";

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
