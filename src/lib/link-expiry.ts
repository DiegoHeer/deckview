// Expiry dates use the browser's time zone: a link "expires on 15 Jan" stops
// at the first moment of 16 Jan for the owner who picked it.

const DEFAULT_DAYS = 30;
const MIN_YEAR = 1970;

export function expiryFromDay(day: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return null;
  const [, y, m, d] = match.map(Number);
  // Date() maps years below 100 to 19xx; a half-typed year is never meant.
  if (y < MIN_YEAR) return null;
  return new Date(y, m - 1, d + 1).getTime();
}

export function expiryDay(expiresAt: number): string {
  const last = new Date(expiresAt - 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${last.getFullYear()}-${pad(last.getMonth() + 1)}-${pad(last.getDate())}`;
}

export function defaultExpiry(now = Date.now()): number {
  return endOfDayIn(DEFAULT_DAYS, now);
}

export function firstExpiryDay(now = Date.now()): string {
  return expiryDay(endOfDayIn(1, now));
}

function endOfDayIn(days: number, now: number): number {
  const today = new Date(now);
  return new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() + days + 1,
  ).getTime();
}
