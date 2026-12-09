import QRCode from "qrcode";
import type { Db } from "@/db/client";
import { DeckError, deckAccess } from "@/db/decks";
import {
  createLink,
  deckLink,
  isLinkNameTaken,
  LinkError,
  type LinkOptions,
  renameLink,
  revokeLink,
  setLinkOptions,
  setLinkPassword,
} from "@/db/links";
import type { PublicLink } from "@/db/schema";
import type { ActionResult } from "@/lib/action-result";
import { mailEnabled } from "@/lib/mail/config";
import { deckErrorMessage } from "./deck-messages";
import { linkNameError } from "./link-name";
import { hashPassword } from "./link-password";
import { passwordError } from "./password-rules";
import { requireOwner, type ShareActor } from "./share-change";

// The client sends the expiry as ms since the epoch, or null for none.
export type LinkOptionsInput = Partial<Omit<LinkOptions, "expiresAt">> & {
  expiresAt?: number | null;
};

export type LinkChange =
  | { kind: "create" }
  | { kind: "rename"; name: string }
  | { kind: "options"; options: LinkOptionsInput }
  | { kind: "password"; password: string | null }
  | { kind: "revoke" };

export type PublicLinkInfo = {
  name: string;
  url: string;
  qrSvg: string;
  requireEmail: boolean;
  verifyEmail: boolean;
  allowComments: boolean;
  mailReady: boolean;
  allowDownload: boolean;
  allowOldVersions: boolean;
  expiresAt: number | null;
  passwordSetAt: number | null;
};

export type NameCheck = { ok: true } | { ok: false; error: string };

const TAKEN = "Already taken";
const NO_LINK = "This deck has no public link.";

const NEEDS_SMTP = "Verifying emails needs email setup (SMTP).";
const NEEDS_ASK_EMAIL = "Turn on \u201cAsk for email\u201d first.";

class LinkRefusal extends Error {}

export function linkChange(
  db: Db,
  actor: ShareActor,
  deckId: string,
  change: LinkChange,
  now = Date.now(),
  canMail: () => boolean = mailEnabled,
): ActionResult {
  try {
    requireOwner(db, actor, deckId);
    return { ok: true, message: apply(db, deckId, change, now, canMail) };
  } catch (e) {
    return { ok: false, error: refusalMessage(e) };
  }
}

export async function linkView(
  db: Db,
  actor: ShareActor,
  deckId: string,
  appUrl: string,
): Promise<{ link: PublicLinkInfo | null } | null> {
  if (deckAccess(db, deckId, actor.id) !== "owner") return null;
  const link = deckLink(db, deckId);
  return { link: link ? await linkInfo(link, appUrl) : null };
}

export function checkLinkName(
  db: Db,
  actor: ShareActor,
  deckId: string,
  name: string,
): NameCheck {
  try {
    requireOwner(db, actor, deckId);
  } catch (e) {
    return { ok: false, error: refusalMessage(e) };
  }
  const error = linkNameError(name);
  if (error) return { ok: false, error };
  if (deckLink(db, deckId)?.name === name) return { ok: true };
  return isLinkNameTaken(db, name) ? { ok: false, error: TAKEN } : { ok: true };
}

function apply(
  db: Db,
  deckId: string,
  change: LinkChange,
  now: number,
  canMail: () => boolean,
) {
  if (change.kind === "create") {
    // One connection: the helpers below run inside this transaction, so a
    // second create waits for the first and then sees its link.
    return db.transaction(
      () => {
        if (deckLink(db, deckId)) {
          throw new LinkRefusal("This deck has a public link already.");
        }
        createLink(db, deckId);
        return "Public link created";
      },
      { behavior: "immediate" },
    );
  }
  const link = deckLink(db, deckId);
  if (!link) throw new LinkError("not_found");
  switch (change.kind) {
    case "rename": {
      const error = linkNameError(change.name);
      if (error) throw new LinkRefusal(error);
      renameLink(db, link.id, change.name);
      return "Link renamed. The old link no longer works.";
    }
    case "options":
      setLinkOptions(
        db,
        link.id,
        toOptions(change.options, link, now, canMail),
      );
      return "Link updated";
    case "password":
      return savePassword(db, link.id, change.password, now);
    case "revoke":
      revokeLink(db, link.id, new Date(now));
      return "Link revoked. It no longer works.";
  }
}

function savePassword(
  db: Db,
  linkId: string,
  password: string | null,
  now: number,
) {
  if (password === null) {
    setLinkPassword(db, linkId, null);
    return "Password removed";
  }
  const error = passwordError(password);
  if (error) throw new LinkRefusal(error);
  setLinkPassword(db, linkId, hashPassword(password), new Date(now));
  return "Password saved";
}

function toOptions(
  input: LinkOptionsInput,
  link: PublicLink,
  now: number,
  canMail: () => boolean,
): Partial<LinkOptions> {
  if (Object.keys(input).length === 0) {
    throw new LinkRefusal("Nothing to change.");
  }
  const { expiresAt, ...flags } = withCommentsRule(
    withVerifyRule(input, link, canMail),
    link,
  );
  if (expiresAt === undefined) return flags;
  if (expiresAt !== null && expiresAt <= now) {
    throw new LinkRefusal("Pick a date in the future.");
  }
  return {
    ...flags,
    expiresAt: expiresAt === null ? null : new Date(expiresAt),
  };
}

function withVerifyRule(
  input: LinkOptionsInput,
  link: PublicLink,
  canMail: () => boolean,
): LinkOptionsInput {
  const asksEmail = input.requireEmail ?? link.requireEmail;
  if (input.verifyEmail === true) {
    if (!canMail()) throw new LinkRefusal(NEEDS_SMTP);
    if (!asksEmail) throw new LinkRefusal(NEEDS_ASK_EMAIL);
  }
  return asksEmail ? input : { ...input, verifyEmail: false };
}

function withCommentsRule(
  input: LinkOptionsInput,
  link: PublicLink,
): LinkOptionsInput {
  const asksEmail = input.requireEmail ?? link.requireEmail;
  if (input.allowComments === true && !asksEmail) {
    throw new LinkRefusal(NEEDS_ASK_EMAIL);
  }
  return asksEmail ? input : { ...input, allowComments: false };
}

async function linkInfo(
  link: PublicLink,
  appUrl: string,
): Promise<PublicLinkInfo> {
  const url = `${appUrl}/s/${link.name}`;
  return {
    name: link.name,
    url,
    qrSvg: await QRCode.toString(url, { type: "svg", margin: 0 }),
    requireEmail: link.requireEmail,
    verifyEmail: link.verifyEmail,
    allowComments: link.allowComments,
    mailReady: mailEnabled(),
    allowDownload: link.allowDownload,
    allowOldVersions: link.allowOldVersions,
    expiresAt: link.expiresAt?.getTime() ?? null,
    passwordSetAt: link.passwordSetAt?.getTime() ?? null,
  };
}

function refusalMessage(e: unknown): string {
  if (e instanceof LinkRefusal) return e.message;
  if (e instanceof DeckError) return deckErrorMessage(e.code);
  if (e instanceof LinkError) return e.code === "name_taken" ? TAKEN : NO_LINK;
  throw e;
}
