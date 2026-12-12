import { z } from "zod";
import { logger } from "@/lib/log";

const log = logger("browser");

export const MAX_REPORT_BYTES = 8192;
export const REPORTS_PER_MINUTE = 20;
const MINUTE_MS = 60_000;

// A deck token, link name or remote code in a URL is a secret, and browser
// errors often quote URLs (pdf.js: "Missing PDF http://…/d/<token>/deck.pdf").
// Also the encoded form: a ?next= query quotes a path as %2Fs%2F<name>.
const SECRET_SEGMENT = /(?:\/|%2F)(d|s|remote)(?:\/|%2F)[^/\s?#&%"')]+/gi;

export function hidePathSecrets(value: string): string {
  return value.replace(SECRET_SEGMENT, "/$1/[hidden]");
}

// Cut, not refused: a long stack is still worth its first lines.
const text = (max: number) =>
  z.string().transform((value) => hidePathSecrets(value.slice(0, max)));

const reportSchema = z.object({
  source: z.string().regex(/^[a-z-]{1,40}$/),
  message: text(500),
  stack: text(2000).optional(),
});

export function parseReport(body: unknown) {
  const parsed = reportSchema.safeParse(body);
  return parsed.success ? parsed.data : null;
}

// In memory: DeckView runs as one container.
const sent = new Map<string, number[]>();

export function isOverLimit(userId: string, now = Date.now()): boolean {
  const recent = (sent.get(userId) ?? []).filter((at) => now - at < MINUTE_MS);
  sent.set(userId, [...recent, now]);
  return recent.length >= REPORTS_PER_MINUTE;
}

export function resetReportLimits(): void {
  sent.clear();
}

export function logReport(
  report: NonNullable<ReturnType<typeof parseReport>>,
  userId: string,
): void {
  log.warn({ ...report, userId }, "Browser error");
}
