import type { Db } from "@/db/client";
import { insertOutbox, type MailKind, type OutboxMessage } from "@/db/outbox";
import { logger } from "@/lib/log";
import { mailEnabled } from "./config";
import { isMailAllowed, type MailGate, readMailSettings } from "./settings";

const log = logger("mail");

// gate: the admin switch that decides this email; by default its own kind.
export type QueuedEmail = OutboxMessage & { gate?: MailGate };

// Guests need the code to open the link, so no switch may stop it.
function defaultGate(kind: MailKind): MailGate {
  return kind === "link_code" ? "always" : kind;
}

// Never throws: an email must never fail the action that caused it.
export function enqueueEmail(
  db: Db,
  { gate, ...message }: QueuedEmail,
  now = new Date(),
): boolean {
  if (!mailEnabled()) return false;
  try {
    const settings = readMailSettings(db);
    if (!isMailAllowed(settings, gate ?? defaultGate(message.kind))) {
      return false;
    }
    insertOutbox(db, message, now);
    return true;
  } catch (e) {
    log.error({ err: e, kind: message.kind }, "Could not queue an email");
    return false;
  }
}
