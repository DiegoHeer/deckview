// Runs in the browser too: Web Crypto only, no node: imports.

export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 128;

export function passwordError(password: string): string | null {
  if (password.length < PASSWORD_MIN) return "Use at least 6 characters.";
  if (password.length > PASSWORD_MAX) return "Use at most 128 characters.";
  return null;
}

// No look-alikes (0/o, 1/l/i), so a password reads well over the phone.
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const GROUPS = 3;
const GROUP_SIZE = 4;
// The largest multiple of the alphabet size below 256: bytes above it are
// dropped, so every character is equally likely.
const BYTE_LIMIT = 256 - (256 % ALPHABET.length);

export function suggestPassword(): string {
  const chars: string[] = [];
  while (chars.length < GROUPS * GROUP_SIZE) {
    for (const byte of crypto.getRandomValues(new Uint8Array(32))) {
      if (byte < BYTE_LIMIT && chars.length < GROUPS * GROUP_SIZE) {
        chars.push(ALPHABET[byte % ALPHABET.length]);
      }
    }
  }
  const groups = [];
  for (let i = 0; i < chars.length; i += GROUP_SIZE) {
    groups.push(chars.slice(i, i + GROUP_SIZE).join(""));
  }
  return groups.join("-");
}
