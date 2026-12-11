import { inArray } from "drizzle-orm";
import type { Db } from "./client";
import { appSetting } from "./schema";

export function readSettings(
  db: Db,
  keys: readonly string[],
): Map<string, string> {
  const rows = db
    .select({ key: appSetting.key, value: appSetting.value })
    .from(appSetting)
    .where(inArray(appSetting.key, [...keys]))
    .all();
  return new Map(rows.map((r) => [r.key, r.value]));
}

export function writeSetting(db: Db, key: string, value: string): void {
  db.insert(appSetting)
    .values({ key, value })
    .onConflictDoUpdate({
      target: appSetting.key,
      set: { value, updatedAt: new Date() },
    })
    .run();
}
