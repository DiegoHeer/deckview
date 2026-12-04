export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { getDb } = await import("./db/client");
  const { migrateDb } = await import("./db/migrate");
  migrateDb(getDb());
}
