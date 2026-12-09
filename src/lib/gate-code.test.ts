import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { createDeck } from "@/db/decks";
import {
  createLink,
  renameLink,
  revokeLink,
  setLinkOptions,
  setLinkPassword,
} from "@/db/links";
import { user } from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import { CODE_IP_LIMIT, resetCodeSends } from "./code-limit";
import { requestGateCode } from "./gate-code";
import type { GateInput } from "./gate-pass";
import { CODE_RESEND_MS, CODES_PER_HOUR } from "./link-codes";
import { hashPassword } from "./link-password";
import { resetPasswordMisses } from "./password-limit";

const secret = "s".repeat(32);
const NOW = Date.UTC(2026, 11, 8);
const NO_SMTP =
  "This link cannot send codes right now. Ask the person who shared it.";
type Sent = { to: string; linkId: string; deckTitle: string; code: string };
let db: Db;
let linkId: string;
let sent: Sent[];

const fakeSend = (_db: Db, mail: Sent) => {
  sent.push(mail);
  return true;
};

const request = (
  input: GateInput,
  deps: Partial<{
    canMail: () => boolean;
    send: (db: Db, mail: Sent) => boolean;
  }> = {},
  { ip = "1.2.3.4", now = NOW, name = "kve-pitch" } = {},
) =>
  requestGateCode(db, secret, name, input, { ip }, now, {
    canMail: () => true,
    send: fakeSend,
    ...deps,
  });

beforeEach(() => {
  resetCodeSends();
  resetPasswordMisses();
  sent = [];
  db = createTestDb();
  db.insert(user)
    .values({ id: "owner", name: "Olga", email: "owner@example.com" })
    .run();
  const deckId = createDeck(db, {
    ownerId: "owner",
    title: "Pitch",
    kind: "html",
    version: {
      originalName: "a.html",
      kind: "html",
      sizeBytes: 1,
      sha256: "x",
    },
  }).deck.id;
  linkId = createLink(db, deckId).id;
  renameLink(db, linkId, "kve-pitch");
  setLinkOptions(db, linkId, { requireEmail: true, verifyEmail: true });
});

describe("requestGateCode", () => {
  it("sends a code to the normalised email", async () => {
    expect(await request({ email: " Anna@Acme.com " })).toEqual({
      ok: true,
      email: "anna@acme.com",
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      to: "anna@acme.com",
      linkId,
      deckTitle: "Pitch",
    });
    expect(sent[0].code).toMatch(/^\d{6}$/);
  });

  it("checks the password before it sends anything", async () => {
    setLinkPassword(db, linkId, hashPassword("secret1"));
    expect(await request({ email: "a@x.com", password: "nope" })).toEqual({
      ok: false,
      error: "Wrong password. Try again.",
    });
    expect(sent).toHaveLength(0);
    expect((await request({ email: "a@x.com", password: "secret1" })).ok).toBe(
      true,
    );
  });

  it("refuses a bad email", async () => {
    expect(await request({ email: "nope" })).toEqual({
      ok: false,
      error: "Enter a full email address.",
    });
    expect(sent).toHaveLength(0);
  });

  it("fails closed without SMTP", async () => {
    expect(
      await request({ email: "a@x.com" }, { canMail: () => false }),
    ).toEqual({ ok: false, error: NO_SMTP });
    expect(sent).toHaveLength(0);
  });

  it("answers the SMTP message when the mail cannot be queued", async () => {
    expect(await request({ email: "a@x.com" }, { send: () => false })).toEqual({
      ok: false,
      error: NO_SMTP,
    });
  });

  it("refuses a link that is not active", async () => {
    revokeLink(db, linkId, new Date(NOW - 1));
    expect(await request({ email: "a@x.com" })).toEqual({
      ok: false,
      error: "This link is not active",
    });
    expect(await request({ email: "a@x.com" }, {}, { name: "nope" })).toEqual({
      ok: false,
      error: "This link is not active",
    });
    expect(sent).toHaveLength(0);
  });

  it("asks for a reload once the owner turned verify off", async () => {
    setLinkOptions(db, linkId, { verifyEmail: false });
    expect(await request({ email: "a@x.com" })).toEqual({
      ok: false,
      error: "Reload the page.",
    });
    expect(sent).toHaveLength(0);
  });

  it("makes the viewer wait before a new code", async () => {
    await request({ email: "a@x.com" });
    expect(
      await request({ email: "a@x.com" }, {}, { now: NOW + 1000 }),
    ).toEqual({
      ok: false,
      error: "Wait a moment before you ask for a new code.",
    });
    expect(sent).toHaveLength(1);
  });

  it("limits the codes per email to a few an hour", async () => {
    for (let i = 0; i < CODES_PER_HOUR; i++) {
      const now = NOW + i * (CODE_RESEND_MS + 1);
      expect((await request({ email: "a@x.com" }, {}, { now })).ok).toBe(true);
    }
    const now = NOW + CODES_PER_HOUR * (CODE_RESEND_MS + 1);
    expect(await request({ email: "a@x.com" }, {}, { now })).toEqual({
      ok: false,
      error: "Too many codes. Try again in an hour.",
    });
  });

  it("limits each IP to 20 codes an hour", async () => {
    for (let i = 0; i < CODE_IP_LIMIT; i++) {
      expect((await request({ email: `a${i}@x.com` })).ok).toBe(true);
    }
    expect(await request({ email: "late@x.com" })).toEqual({
      ok: false,
      error: "Too many codes. Try again in an hour.",
    });
    expect(sent).toHaveLength(CODE_IP_LIMIT);
    const other = await request({ email: "late@x.com" }, {}, { ip: "5.6.7.8" });
    expect(other.ok).toBe(true);
  });
});
