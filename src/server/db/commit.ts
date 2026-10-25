import { type SQL, sql } from "drizzle-orm";
import { SQLiteSyncDialect } from "drizzle-orm/sqlite-core";

const dialect = new SQLiteSyncDialect();

export class AssetUnavailable extends Error {
  constructor() {
    super("图片已过期或不可用，请重新上传后保存。");
  }
}
export class RevisionConflict extends Error {
  constructor() {
    super("衣橱已发生变化，请刷新后重新确认。");
  }
}

export function prepared(db: D1Database, query: SQL): D1PreparedStatement {
  const compiled = dialect.sqlToQuery(query);
  return db.prepare(compiled.sql).bind(...compiled.params);
}

export async function initializeRevision(db: D1Database, userId: string) {
  await prepared(
    db,
    sql`INSERT INTO wardrobe_revisions(user_id) VALUES(${userId}) ON CONFLICT(user_id) DO NOTHING`,
  ).run();
}

/** 每条业务语句必须使用 guard；版本失败时整个 batch 都是无操作。 */
export async function commitWardrobeChange(
  db: D1Database,
  userId: string,
  expectedRevision: number,
  build: (guard: SQL) => SQL[],
): Promise<number> {
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
    throw new Error("非法衣橱版本");
  }
  const token = crypto.randomUUID();
  const guard = sql`EXISTS(SELECT 1 FROM wardrobe_revisions WHERE user_id=${userId} AND last_mutation_token=${token})`;
  const mutations = build(guard);
  if (!mutations.length) throw new Error("提交没有变更");
  const statements = [
    sql`UPDATE wardrobe_revisions SET revision=revision+1, last_mutation_token=${token}
        WHERE user_id=${userId} AND revision=${expectedRevision}`,
    ...mutations,
  ];
  let results: D1Result[];
  try {
    results = await db.batch(statements.map((statement) => prepared(db, statement)));
  } catch (error) {
    if (error instanceof Error && error.message.includes("ASSET_NOT_READY"))
      throw new AssetUnavailable();
    throw error;
  }
  if (results[0]?.meta.changes !== 1) throw new RevisionConflict();
  return expectedRevision + 1;
}
