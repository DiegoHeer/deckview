import { mkdirSync } from "node:fs";
import { join } from "node:path";
import Database from "better-sqlite3";
import {
  type BetterSQLite3Database,
  drizzle,
} from "drizzle-orm/better-sqlite3";
import { dataDir } from "@/lib/data-dir";

export type Db = BetterSQLite3Database & { $client: Database.Database };

let shared: Db | undefined;

export function openDb(file: string): Db {
  const client = new Database(file);
  client.pragma("journal_mode = WAL");
  client.pragma("foreign_keys = ON");
  client.pragma("busy_timeout = 5000");
  return drizzle({ client, casing: "snake_case" });
}

export function getDb(): Db {
  if (!shared) {
    mkdirSync(dataDir(), { recursive: true });
    shared = openDb(join(dataDir(), "app.db"));
  }
  return shared;
}

export function closeDb(): void {
  shared?.$client.close();
  shared = undefined;
}
