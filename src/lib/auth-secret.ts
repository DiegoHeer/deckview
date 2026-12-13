import { randomBytes } from "node:crypto";
import {
  chmodSync,
  linkSync,
  readFileSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { dataDir } from "./data-dir";

export const AUTH_SECRET_FILE = "auth-secret";
const MIN_LENGTH = 32;
const OWNER_ONLY = 0o600;

export function loadAuthSecret(dir: string): string {
  const file = join(dir, AUTH_SECRET_FILE);
  createIfMissing(file);
  keepPrivate(file);
  const secret = readFileSync(file, "utf8").trim();
  if (secret.length < MIN_LENGTH) {
    throw new Error(
      `The sign-in secret in ${file} is shorter than ${MIN_LENGTH} characters. Delete the file to make a new one (everyone is signed out), or set AUTH_SECRET.`,
    );
  }
  return secret;
}

// Written whole to a temp file, then linked in: a crash never leaves a half-written secret.
function createIfMissing(file: string): void {
  const temp = `${file}.${randomBytes(6).toString("hex")}.tmp`;
  try {
    writeFileSync(temp, randomBytes(32).toString("hex"), { mode: OWNER_ONLY });
    linkSync(temp, file);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") return;
    throw new Error(
      `Cannot create the sign-in secret ${file}. Make the data folder writable for uid 1000, or set AUTH_SECRET.`,
      { cause: err },
    );
  } finally {
    try {
      unlinkSync(temp);
    } catch {}
  }
}

function keepPrivate(file: string): void {
  if ((statSync(file).mode & 0o077) === 0) return;
  try {
    chmodSync(file, OWNER_ONLY);
  } catch {}
}

let stored: string | undefined;

export function storedAuthSecret(): string {
  stored ??= loadAuthSecret(dataDir());
  return stored;
}

export function authSecretProblem(
  env: Record<string, string | undefined> = process.env,
  load: () => string = storedAuthSecret,
): string | null {
  if (env.AUTH_SECRET?.trim()) return null;
  try {
    load();
    return null;
  } catch (err) {
    return (err as Error).message;
  }
}
