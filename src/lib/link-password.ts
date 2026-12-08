import { randomBytes, scrypt, scryptSync, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { PASSWORD_MAX } from "./password-rules";

const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

const SALT_BYTES = 16;
const KEY_BYTES = 32;

// scrypt$<salt>$<key>, both base64url.
export function hashPassword(password: string): string {
  const salt = randomBytes(SALT_BYTES);
  const key = scryptSync(password, salt, KEY_BYTES);
  return `scrypt$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

// Async and length-capped: anyone with the link can call this, so one check
// must not block the server or hash a huge input.
export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  if (password.length > PASSWORD_MAX) return false;
  const [scheme, salt, key] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !key) return false;
  const expected = Buffer.from(key, "base64url");
  if (expected.length !== KEY_BYTES) return false;
  const given = await scryptAsync(
    password,
    Buffer.from(salt, "base64url"),
    KEY_BYTES,
  );
  return timingSafeEqual(given, expected);
}
