"use server";

import { cookies } from "next/headers";
import { getDb } from "@/db/client";
import { findLinkByName } from "@/db/links";
import {
  changeGuestComment,
  type GuestCookies,
  loadGuestComments,
} from "@/lib/comments/guest";
import type { CommentChange, CommentsResult } from "@/lib/comments/service";
import { readAuthEnv } from "@/lib/env";
import { GATE_COOKIE } from "@/lib/link-gate";
import {
  gateCookieOptions,
  VISIT_COOKIE,
  VISITOR_COOKIE,
} from "@/lib/visit-cookies";

async function guestCookies(): Promise<GuestCookies> {
  const jar = await cookies();
  return {
    gate: jar.get(GATE_COOKIE)?.value,
    visitor: jar.get(VISITOR_COOKIE)?.value,
    visit: jar.get(VISIT_COOKIE)?.value,
  };
}

export async function loadGuestCommentsAction(
  name: string,
  version: number,
): Promise<CommentsResult> {
  const { secret } = readAuthEnv();
  const jar = await guestCookies();
  return loadGuestComments(getDb(), secret, String(name), jar, Number(version));
}

export async function changeGuestCommentAction(
  name: string,
  version: number,
  change: CommentChange,
): Promise<CommentsResult> {
  const { secret } = readAuthEnv();
  const jar = await guestCookies();
  return changeGuestComment(
    getDb(),
    secret,
    String(name),
    jar,
    Number(version),
    change,
  );
}

// Sends the guest back to the gate, so a new cookie can carry the email.
export async function regateAction(name: string): Promise<void> {
  const link = findLinkByName(getDb(), String(name));
  if (!link) return;
  const { appUrl } = readAuthEnv();
  (await cookies()).delete({
    name: GATE_COOKIE,
    ...gateCookieOptions(appUrl, link.name),
  });
}
