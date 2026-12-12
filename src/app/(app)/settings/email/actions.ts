"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import type { ActionResult } from "@/lib/action-result";
import { logger } from "@/lib/log";
import { parseMailSwitch, setMailSetting } from "@/lib/mail/settings";
import { requireAdmin } from "@/lib/session";

export async function setMailSwitchAction(
  key: string,
  on: boolean,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const change = parseMailSwitch(key, on);
  if (!change) return { ok: false, error: "Unknown setting" };
  setMailSetting(getDb(), change.key, change.on);
  logger("audit").info(
    { adminId: admin.id, key: change.key, on: change.on },
    "Mail setting changed",
  );
  revalidatePath("/settings/email");
  return { ok: true, message: "Saved" };
}
