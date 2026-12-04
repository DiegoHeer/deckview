import { join } from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import type { Db } from "./client";

export function migrationsFolder(): string {
  return join(process.cwd(), "drizzle");
}

export function migrateDb(db: Db): void {
  migrate(db, { migrationsFolder: migrationsFolder() });
}
