import type { Db } from "@/db/client";
import { dueOutbox, markAttemptFailed, markSent } from "@/db/outbox";

export type OutgoingEmail = {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
};

export type Transport = { send(email: OutgoingEmail): Promise<void> };

const BATCH = 20;

export async function deliverDue(
  db: Db,
  transport: Transport,
  from: string,
  now = new Date(),
): Promise<{ sent: number; failed: number }> {
  let sent = 0;
  let failed = 0;
  for (const row of dueOutbox(db, now, BATCH)) {
    try {
      await transport.send({
        from,
        to: row.to,
        subject: row.subject,
        text: row.text,
        html: row.html,
      });
      markSent(db, row.id);
      sent++;
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      markAttemptFailed(db, row.id, error, now);
      console.error(
        `Mail ${row.id} (${row.kind}) failed, attempt ${row.attempts + 1}: ${error}`,
      );
      failed++;
    }
  }
  return { sent, failed };
}

export function isMissingTable(error: unknown): boolean {
  return (
    error instanceof Error &&
    error.message.includes("no such table: email_outbox")
  );
}
