import { type Db, openDb } from "./client";
import { migrateDb } from "./migrate";

export function createTestDb(): Db {
  const db = openDb(":memory:");
  migrateDb(db);
  return db;
}
