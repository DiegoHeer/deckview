"use server";

import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { inviteMany, UserError } from "@/db/users";
import type { ActionResult } from "@/lib/action-result";
import { requireAdmin } from "@/lib/session";
import { userErrorMessage } from "@/lib/user-messages";

export async function sendInvites(emails: string[]): Promise<ActionResult> {
  const admin = await requireAdmin();
  try {
    inviteMany(getDb(), emails, admin.id);
  } catch (e) {
    if (e instanceof UserError) {
      return { ok: false, error: userErrorMessage(e.code) };
    }
    throw e;
  }
  redirect("/");
}
