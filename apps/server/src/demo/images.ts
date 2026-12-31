import { type SQL, sql } from "drizzle-orm";
import { DEMO_USER_ID } from "./identity";
import images from "./images.json";

export const demoImages = images;

// 精确匹配受版本控制的种子清单，不能让访客上传或其他用户资产获得永久保留。
export function isDemoSeedAsset(owner: SQL, id: SQL, objectKey: SQL): SQL {
  return sql`(${owner}=${DEMO_USER_ID} AND EXISTS(
    SELECT 1 FROM json_each(${JSON.stringify(demoImages)}) seed
    WHERE json_extract(seed.value,'$.id')=${id}
      AND json_extract(seed.value,'$.objectKey')=${objectKey}
  ))`;
}
