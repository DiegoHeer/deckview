const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Trimmed and lowercased, as Better Auth matches emails in lowercase.
export function normaliseEmail(input: string): string | null {
  const email = input.trim().toLowerCase();
  return EMAIL.test(email) ? email : null;
}
