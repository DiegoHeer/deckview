import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dataDir } from "./data-dir";

export const AUTH_SECRET_FILE = "auth-secret";
const MIN_LENGTH = 32;

export function loadAuthSecret(dir: string): string {
  const file = join(dir, AUTH_SECRET_FILE);
  createIfMissing(file);
  const secret = readFileSync(file, "utf8").trim();
  if (secret.length < MIN_LENGTH) {
    throw new Error(
      `The sign-in secret in ${file} is shorter than ${MIN_LENGTH} characters. Delete the file to make a new one (everyone is signed out), or set AUTH_SECRET.`,
    );
  }
  return secret;
}

function createIfMissing(file: string): void {
  try {
    writeFileSync(file, randomBytes(32).toString("hex"), {
      flag: "wx",
      mode: 0o600,
    });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") return;
    throw new Error(
      `Cannot create the sign-in secret ${file}. Make the data folder writable for uid 1000, or set AUTH_SECRET.`,
      { cause: err },
    );
  }
}

let stored: string | undefined;

export function storedAuthSecret(): string {
  stored ??= loadAuthSecret(dataDir());
  return stored;
}
