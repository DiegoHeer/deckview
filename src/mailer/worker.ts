import type { Db } from "@/db/client";
import {
  dueOutbox,
  markAttemptFailed,
  markSent,
  type OutboxRow,
} from "@/db/outbox";
import { LOGO_CID } from "@/lib/mail/templates/layout";
import { LOGO_PNG_BASE64 } from "./logo";

type Attachment = {
  filename: string;
  content: Buffer;
  cid: string;
  contentType: string;
};

export type OutgoingEmail = {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  attachments?: Attachment[];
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
    const error = await sendRow(transport, from, row);
    if (error) {
      markAttemptFailed(db, row.id, error);
      console.error(
        `Mail ${row.id} (${row.kind}) failed, attempt ${row.attempts + 1}: ${error}`,
      );
      failed++;
      continue;
    }
    sent++;
    try {
      markSent(db, row.id);
    } catch (e) {
      // Delivered, so never count it as a failed attempt.
      console.error(`Mail ${row.id} was sent but not marked sent:`, e);
    }
  }
  return { sent, failed };
}

async function sendRow(
  transport: Transport,
  from: string,
  row: OutboxRow,
): Promise<string | null> {
  try {
    await transport.send({
      from,
      to: row.to,
      subject: row.subject,
      text: row.text,
      html: row.html,
      attachments: row.html.includes(`cid:${LOGO_CID}`)
        ? [logoAttachment()]
        : undefined,
    });
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

function logoAttachment(): Attachment {
  return {
    filename: "deckview.png",
    content: Buffer.from(LOGO_PNG_BASE64, "base64"),
    cid: LOGO_CID,
    contentType: "image/png",
  };
}

export function isMissingTable(error: unknown): boolean {
  return (
    error instanceof Error &&
    error.message.includes("no such table: email_outbox")
  );
}
