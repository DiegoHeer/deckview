export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { getDb } = await import("./db/client");
  const { migrateDb } = await import("./db/migrate");
  const { missingAuthEnv } = await import("./lib/env");
  const { clearStaging } = await import("./lib/upload/store");
  const { fillThumbStamps } = await import("./lib/thumbnail/stamps");
  migrateDb(getDb());
  clearStaging();
  fillThumbStamps(getDb());
  const missing = missingAuthEnv();
  if (missing.length > 0) {
    console.error(
      `DeckView is not configured. Missing or invalid: ${missing.join(", ")}`,
    );
  }
}
