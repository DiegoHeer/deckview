"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import type { ActionResult } from "@/lib/action-result";
import { parseMailSwitch, setMailSetting } from "@/lib/mail/settings";
import { requireAdmin } from "@/lib/session";

export async function setMailSwitchAction(
  key: string,
  on: boolean,
): Promise<ActionResult> {
  await requireAdmin();
  const change = parseMailSwitch(key, on);
  if (!change) return { ok: false, error: "Unknown setting" };
  setMailSetting(getDb(), change.key, change.on);
  revalidatePath("/settings/email");
  return { ok: true, message: "Saved" };
}
