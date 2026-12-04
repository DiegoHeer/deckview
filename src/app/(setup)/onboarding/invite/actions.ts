"use server";

import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { inviteMany, PeopleError } from "@/db/people";
import { type ActionResult, peopleErrorMessage } from "@/lib/people-messages";
import { requireAdmin } from "@/lib/session";

export async function sendInvites(emails: string[]): Promise<ActionResult> {
  const admin = await requireAdmin();
  try {
    inviteMany(getDb(), emails, admin.id);
  } catch (e) {
    if (e instanceof PeopleError) {
      return { ok: false, error: peopleErrorMessage(e.code) };
    }
    throw e;
  }
  redirect("/");
}
