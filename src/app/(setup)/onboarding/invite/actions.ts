"use server";

import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { inviteMany, UserError } from "@/db/users";
import type { ActionResult } from "@/lib/action-result";
import { logger } from "@/lib/log";
import { emailInvite } from "@/lib/mail";
import { requireAdmin } from "@/lib/session";
import { userErrorMessage } from "@/lib/user-messages";

export async function sendInvites(emails: string[]): Promise<ActionResult> {
  const admin = await requireAdmin();
  try {
    const invited = inviteMany(getDb(), emails, admin.id);
    const inviterName = admin.name || admin.email;
    for (const person of invited) {
      emailInvite(getDb(), { to: person.email, inviterName });
    }
    logger("audit").info(
      { adminId: admin.id, userIds: invited.map((person) => person.id) },
      "Users invited",
    );
  } catch (e) {
    if (e instanceof UserError) {
      return { ok: false, error: userErrorMessage(e.code) };
    }
    throw e;
  }
  redirect("/");
}
