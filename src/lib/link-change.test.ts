import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import { createDeck } from "@/db/decks";
import { createLink, deckLink, renameLink } from "@/db/links";
import { user } from "@/db/schema";
import { setShare } from "@/db/shares";
import { createTestDb } from "@/db/test-db";
import {
  checkLinkName,
  type LinkChange,
  type LinkOptionsInput,
  linkChange,
  linkView,
} from "./link-change";
import { verifyPassword } from "./link-password";
import type { ShareActor } from "./share-change";

let db: Db;
let deckId: string;

const owner: ShareActor = { id: "owner" };
const viewer: ShareActor = { id: "viewer" };
const APP_URL = "https://deck.example.com";
const NOW = Date.UTC(2026, 11, 7);

function newDeck(title: string) {
  return createDeck(db, {
    ownerId: "owner",
    title,
    kind: "html",
    version: {
      originalName: "a.html",
      kind: "html",
      sizeBytes: 1,
      sha256: "x",
    },
  }).deck.id;
}

const change = (c: LinkChange, actor = owner) =>
  linkChange(db, actor, deckId, c, NOW);

beforeEach(() => {
  db = createTestDb();
  db.insert(user)
    .values([
      { id: "owner", name: "Olga", email: "owner@example.com" },
      { id: "viewer", name: "Vic", email: "viewer@example.com" },
    ])
    .run();
  deckId = newDeck("Pitch");
  setShare(db, deckId, "viewer", "view");
});

describe("linkChange for a non-owner", () => {
  it("refuses every change", async () => {
    const changes: LinkChange[] = [
      { kind: "create" },
      { kind: "rename", name: "kve-pitch" },
      { kind: "options", options: { allowDownload: true } },
      { kind: "revoke" },
      { kind: "password", password: "secret1" },
      { kind: "password", password: null },
    ];
    for (const c of changes) {
      expect(change(c, viewer)).toEqual({
        ok: false,
        error: "Only the owner can share this deck.",
      });
    }
    expect(await linkView(db, viewer, deckId, APP_URL)).toBeNull();
  });
});

describe("linkChange by the owner", () => {
  it("creates one link", () => {
    expect(change({ kind: "create" })).toEqual({
      ok: true,
      message: "Public link created",
    });
    expect(change({ kind: "create" })).toEqual({
      ok: false,
      error: "This deck has a public link already.",
    });
  });

  it("renames the link", () => {
    expect(change({ kind: "rename", name: "kve-pitch" })).toEqual({
      ok: false,
      error: "This deck has no public link.",
    });
    change({ kind: "create" });
    expect(change({ kind: "rename", name: "kve-" })).toEqual({
      ok: false,
      error: "No hyphen at the start or end.",
    });
    expect(change({ kind: "rename", name: "kve-pitch" })).toEqual({
      ok: true,
      message: "Link renamed. The old link no longer works.",
    });
    expect(deckLink(db, deckId)?.name).toBe("kve-pitch");
  });

  it("refuses a taken name", () => {
    const other = createLink(db, newDeck("Other"));
    renameLink(db, other.id, "kve-pitch");
    change({ kind: "create" });
    expect(change({ kind: "rename", name: "kve-pitch" })).toEqual({
      ok: false,
      error: "Already taken",
    });
  });

  it("saves options and refuses a past expiry", () => {
    change({ kind: "create" });
    expect(
      change({ kind: "options", options: { expiresAt: NOW - 1 } }),
    ).toEqual({ ok: false, error: "Pick a date in the future." });
    expect(
      change({
        kind: "options",
        options: { allowDownload: true, expiresAt: NOW + 86_400_000 },
      }),
    ).toEqual({ ok: true, message: "Link updated" });
    expect(deckLink(db, deckId)).toMatchObject({
      allowDownload: true,
      expiresAt: new Date(NOW + 86_400_000),
    });
    change({ kind: "options", options: { expiresAt: null } });
    expect(deckLink(db, deckId)?.expiresAt).toBeNull();
  });

  it("refuses an options change with nothing in it", () => {
    change({ kind: "create" });
    expect(change({ kind: "options", options: {} })).toEqual({
      ok: false,
      error: "Nothing to change.",
    });
  });

  it("revokes the link", async () => {
    change({ kind: "create" });
    expect(change({ kind: "revoke" })).toEqual({
      ok: true,
      message: "Link revoked. It no longer works.",
    });
    expect((await linkView(db, owner, deckId, APP_URL))?.link).toBeNull();
  });
});

describe("linkChange for the password", () => {
  beforeEach(() => change({ kind: "create" }));

  it("saves a hash that verifies, never the password", async () => {
    expect(change({ kind: "password", password: "secret1" })).toEqual({
      ok: true,
      message: "Password saved",
    });
    const link = deckLink(db, deckId);
    expect(link?.passwordSetAt?.getTime()).toBe(NOW);
    expect(link?.passwordHash).not.toContain("secret1");
    expect(await verifyPassword("secret1", link?.passwordHash ?? "")).toBe(
      true,
    );
  });

  it("refuses a short password", () => {
    expect(change({ kind: "password", password: "12345" })).toEqual({
      ok: false,
      error: "Use at least 6 characters.",
    });
    expect(deckLink(db, deckId)?.passwordHash).toBeNull();
  });

  it("removes the password", () => {
    change({ kind: "password", password: "secret1" });
    expect(change({ kind: "password", password: null })).toEqual({
      ok: true,
      message: "Password removed",
    });
    expect(deckLink(db, deckId)).toMatchObject({
      passwordHash: null,
      passwordSetAt: null,
    });
  });
});

describe("linkView", () => {
  it("gives the owner the URL, a QR code and the options", async () => {
    change({ kind: "create" });
    change({ kind: "rename", name: "kve-pitch" });
    const view = await linkView(db, owner, deckId, APP_URL);
    expect(view?.link).toMatchObject({
      name: "kve-pitch",
      url: "https://deck.example.com/s/kve-pitch",
      requireEmail: false,
      allowComments: false,
      allowDownload: false,
      allowOldVersions: false,
      expiresAt: null,
    });
    expect(view?.link?.qrSvg.startsWith("<svg")).toBe(true);
  });

  it("says when the password was set, and never sends the hash", async () => {
    change({ kind: "create" });
    expect((await linkView(db, owner, deckId, APP_URL))?.link).toMatchObject({
      passwordSetAt: null,
    });
    change({ kind: "password", password: "secret1" });
    const link = (await linkView(db, owner, deckId, APP_URL))?.link;
    expect(link?.passwordSetAt).toBe(NOW);
    expect(JSON.stringify(link)).not.toContain("scrypt");
  });
});

describe("verify email option", () => {
  const on = () => true;
  const off = () => false;
  const link = () => deckLink(db, deckId);
  const opts = (options: LinkOptionsInput, canMail = on) =>
    linkChange(db, owner, deckId, { kind: "options", options }, NOW, canMail);

  beforeEach(() => change({ kind: "create" }));

  it("accepts both in one call", () => {
    expect(opts({ requireEmail: true, verifyEmail: true }).ok).toBe(true);
    expect(link()).toMatchObject({ requireEmail: true, verifyEmail: true });
  });
  it("refuses verify without ask-for-email", () => {
    expect(opts({ verifyEmail: true })).toEqual({
      ok: false,
      error: "Turn on \u201cAsk for email\u201d first.",
    });
  });
  it("refuses verify on without SMTP", () => {
    opts({ requireEmail: true });
    expect(opts({ verifyEmail: true }, off)).toEqual({
      ok: false,
      error: "Verifying emails needs email setup (SMTP).",
    });
  });
  it("always accepts verify off", () => {
    opts({ requireEmail: true, verifyEmail: true });
    expect(opts({ verifyEmail: false }, off).ok).toBe(true);
    expect(link()?.verifyEmail).toBe(false);
  });
  it("turning off ask-for-email also turns off verify", () => {
    opts({ requireEmail: true, verifyEmail: true });
    opts({ requireEmail: false }, off);
    expect(link()).toMatchObject({ requireEmail: false, verifyEmail: false });
  });
});

describe("allow comments option", () => {
  const link = () => deckLink(db, deckId);
  const opts = (options: LinkOptionsInput) =>
    linkChange(
      db,
      owner,
      deckId,
      { kind: "options", options },
      NOW,
      () => true,
    );

  beforeEach(() => change({ kind: "create" }));

  it("accepts both in one call", () => {
    expect(opts({ requireEmail: true, allowComments: true }).ok).toBe(true);
    expect(link()).toMatchObject({ requireEmail: true, allowComments: true });
  });
  it("refuses comments without ask-for-email", () => {
    expect(opts({ allowComments: true })).toEqual({
      ok: false,
      error: "Turn on “Ask for email” first.",
    });
    expect(link()?.allowComments).toBe(false);
  });
  it("always accepts comments off", () => {
    opts({ requireEmail: true, allowComments: true });
    expect(opts({ allowComments: false }).ok).toBe(true);
    expect(link()?.allowComments).toBe(false);
  });
  it("turning off ask-for-email also turns off comments", () => {
    opts({ requireEmail: true, allowComments: true });
    opts({ requireEmail: false });
    expect(link()).toMatchObject({ requireEmail: false, allowComments: false });
  });
});

describe("linkView mail state", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("reports verify state and mail readiness", async () => {
    vi.stubEnv("SMTP_HOST", "");
    change({ kind: "create" });
    const view = await linkView(db, owner, deckId, APP_URL);
    expect(view?.link).toMatchObject({ verifyEmail: false, mailReady: false });
  });
});

describe("checkLinkName", () => {
  it("accepts the deck's own name and refuses another deck's name", () => {
    change({ kind: "create" });
    change({ kind: "rename", name: "kve-pitch" });
    const other = createLink(db, newDeck("Other"));
    renameLink(db, other.id, "other-pitch");

    expect(checkLinkName(db, owner, deckId, "kve-pitch")).toEqual({ ok: true });
    expect(checkLinkName(db, owner, deckId, "fresh-name")).toEqual({
      ok: true,
    });
    expect(checkLinkName(db, owner, deckId, "other-pitch")).toEqual({
      ok: false,
      error: "Already taken",
    });
    expect(checkLinkName(db, owner, deckId, "ab")).toEqual({
      ok: false,
      error: "Use 3 to 40 characters.",
    });
  });

  it("refuses a non-owner", () => {
    expect(checkLinkName(db, viewer, deckId, "fresh-name")).toEqual({
      ok: false,
      error: "Only the owner can share this deck.",
    });
  });
});
