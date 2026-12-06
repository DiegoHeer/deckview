import { join } from "node:path";

export function dataDir(): string {
  return process.env.DATA_DIR || "/data";
}

export function stagingDir(): string {
  return join(dataDir(), "tmp");
}

export function deckVersionDir(deckId: string, number: number): string {
  return join("decks", deckId, `v${number}`);
}
