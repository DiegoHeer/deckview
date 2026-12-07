"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { readAuthEnv } from "@/lib/env";
import {
  checkLinkName,
  type LinkChange,
  type LinkOptionsInput,
  linkChange,
  linkView,
  type NameCheck,
  type PublicLinkInfo,
} from "@/lib/link-change";
import type { ActionResult } from "@/lib/people-messages";
import { requireUser } from "@/lib/session";

// Null unless the caller owns the deck.
export async function loadLink(
  deckId: string,
): Promise<{ link: PublicLinkInfo | null } | null> {
  const user = await requireUser();
  return linkView(getDb(), user, String(deckId), readAuthEnv().appUrl);
}

async function change(deckId: string, what: LinkChange): Promise<ActionResult> {
  const user = await requireUser();
  const id = String(deckId);
  const result = linkChange(getDb(), user, id, what);
  if (result.ok) {
    revalidatePath("/");
    revalidatePath(`/decks/${id}`);
  }
  return result;
}

export async function createLinkAction(deckId: string): Promise<ActionResult> {
  return change(deckId, { kind: "create" });
}

export async function renameLinkAction(
  deckId: string,
  name: string,
): Promise<ActionResult> {
  return change(deckId, { kind: "rename", name: String(name) });
}

export async function setLinkOptionsAction(
  deckId: string,
  options: LinkOptionsInput,
): Promise<ActionResult> {
  return change(deckId, { kind: "options", options: cleanOptions(options) });
}

export async function revokeLinkAction(deckId: string): Promise<ActionResult> {
  return change(deckId, { kind: "revoke" });
}

export async function checkLinkNameAction(
  deckId: string,
  name: string,
): Promise<NameCheck> {
  const user = await requireUser();
  return checkLinkName(getDb(), user, String(deckId), String(name));
}

// Server actions take any JSON from the client: keep only known, typed fields.
function cleanOptions(input: LinkOptionsInput): LinkOptionsInput {
  const out: LinkOptionsInput = {};
  for (const key of [
    "requireEmail",
    "allowDownload",
    "allowOldVersions",
  ] as const) {
    if (typeof input?.[key] === "boolean") out[key] = input[key];
  }
  const expiresAt = input?.expiresAt;
  if (expiresAt === null || Number.isFinite(expiresAt))
    out.expiresAt = expiresAt;
  return out;
}
