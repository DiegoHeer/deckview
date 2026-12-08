import type { Db } from "@/db/client";
import { insertOutbox, type OutboxMessage } from "@/db/outbox";
import { mailEnabled } from "./config";

// Never throws: an email must never fail the action that caused it.
export function enqueueEmail(db: Db, message: OutboxMessage): boolean {
  if (!mailEnabled()) return false;
  try {
    insertOutbox(db, message);
    return true;
  } catch (e) {
    console.error(`Could not queue the ${message.kind} email:`, e);
    return false;
  }
}
