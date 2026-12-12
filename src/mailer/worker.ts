import type { Db } from "@/db/client";
import {
  dueOutbox,
  markAttemptFailed,
  markGivenUp,
  markSent,
  type OutboxRow,
} from "@/db/outbox";
import { CODE_MAIL_MAX_AGE_MS } from "@/lib/code-timing";
import { logger } from "@/lib/log";
import { LOGO_CID } from "@/lib/mail/templates/layout";
import { LOGO_PNG_BASE64 } from "./logo";

const log = logger("mailer");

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
    if (isStaleCode(row, now)) {
      markGivenUp(db, row.id, "expired");
      log.warn({ mailId: row.id, kind: row.kind }, "Mail expired");
      failed++;
      continue;
    }
    const error = await sendRow(transport, from, row);
    if (error) {
      const { givenUp } = markAttemptFailed(db, row.id, error);
      log.error(
        {
          mailId: row.id,
          kind: row.kind,
          attempt: row.attempts + 1,
          reason: error,
        },
        "Mail failed",
      );
      if (givenUp) {
        log.error(
          { mailId: row.id, kind: row.kind, attempts: row.attempts + 1 },
          "Mail given up",
        );
      }
      failed++;
      continue;
    }
    sent++;
    try {
      markSent(db, row.id);
    } catch (e) {
      // Delivered, so never count it as a failed attempt.
      log.error(
        { err: e, mailId: row.id },
        "Mail was sent but not marked sent",
      );
    }
  }
  return { sent, failed };
}

function isStaleCode(row: OutboxRow, now: Date): boolean {
  return (
    row.kind === "link_code" &&
    now.getTime() - row.createdAt.getTime() > CODE_MAIL_MAX_AGE_MS
  );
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
