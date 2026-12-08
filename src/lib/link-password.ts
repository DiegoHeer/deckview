import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 128;

const SALT_BYTES = 16;
const KEY_BYTES = 32;

export function passwordError(password: string): string | null {
  if (password.length < PASSWORD_MIN) return "Use at least 6 characters.";
  if (password.length > PASSWORD_MAX) return "Use at most 128 characters.";
  return null;
}

// scrypt$<salt>$<key>, both base64url.
export function hashPassword(password: string): string {
  const salt = randomBytes(SALT_BYTES);
  const key = scryptSync(password, salt, KEY_BYTES);
  return `scrypt$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, key] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !key) return false;
  const expected = Buffer.from(key, "base64url");
  if (expected.length !== KEY_BYTES) return false;
  const given = scryptSync(password, Buffer.from(salt, "base64url"), KEY_BYTES);
  return timingSafeEqual(given, expected);
}
