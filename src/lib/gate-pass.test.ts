import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { createDeck } from "@/db/decks";
import {
  createLink,
  findLinkByName,
  renameLink,
  setLinkOptions,
  setLinkPassword,
} from "@/db/links";
import { linkVisit, user } from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import { type GateInput, passGate } from "./gate-pass";
import { readGate } from "./link-gate";
import { hashPassword } from "./link-password";
import {
  PASSWORD_MISS_LIMIT,
  PASSWORD_MISS_WINDOW_MS,
  resetPasswordMisses,
} from "./password-limit";

const secret = "s".repeat(32);
const NOW = Date.UTC(2026, 11, 8);
const client = { ip: "1.2.3.4", userAgent: "Firefox" };
let db: Db;
let linkId: string;

const pass = (input: GateInput, ip = client.ip, now = NOW) =>
  passGate(db, secret, "kve-pitch", input, { ...client, ip }, now);
const visits = () => db.select().from(linkVisit).all();
const row = () => findLinkByName(db, "kve-pitch") ?? fail();

function fail(): never {
  throw new Error("no link");
}

beforeEach(() => {
  resetPasswordMisses();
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
});

describe("passGate with a password only", () => {
  beforeEach(() => setLinkPassword(db, linkId, hashPassword("secret1")));

  it("lets the right password in with a cookie without email", async () => {
    const result = await pass({ password: "secret1" });
    expect(result).toMatchObject({ ok: true, linkName: "kve-pitch" });
    if (!result.ok || !result.cookie) return fail();
    expect(readGate(result.cookie, row(), secret)).toEqual({ email: null });
  });

  it("does not record a visit when the gate is passed", async () => {
    await pass({ password: "secret1" });
    expect(visits()).toEqual([]);
  });

  it("refuses a wrong password and records no visit", async () => {
    expect(await pass({ password: "secret2" })).toEqual({
      ok: false,
      error: "Wrong password. Try again.",
    });
    expect(await pass({})).toMatchObject({ ok: false });
    expect(visits()).toEqual([]);
  });

  it("stops an IP after 10 wrong tries, for an hour", async () => {
    for (let i = 0; i < PASSWORD_MISS_LIMIT; i++)
      await pass({ password: "nope11" });
    expect(await pass({ password: "secret1" })).toEqual({
      ok: false,
      error: "Too many tries. Try again in an hour.",
    });
    expect((await pass({ password: "secret1" }, "5.6.7.8")).ok).toBe(true);
    const later = NOW + PASSWORD_MISS_WINDOW_MS + 1;
    expect((await pass({ password: "secret1" }, client.ip, later)).ok).toBe(
      true,
    );
  });

  it("lets a right password in after a few wrong ones", async () => {
    await pass({ password: "nope11" });
    await pass({ password: "nope22" });
    expect((await pass({ password: "secret1" })).ok).toBe(true);
  });
});

describe("passGate with email and password", () => {
  beforeEach(() => {
    setLinkOptions(db, linkId, { requireEmail: true });
    setLinkPassword(db, linkId, hashPassword("secret1"));
  });

  it("needs both to be right", async () => {
    const email = "guest@customer.com";
    expect((await pass({ email, password: "secret2" })).ok).toBe(false);
    const result = await pass({ email, password: "secret1" });
    if (!result.ok || !result.cookie) return fail();
    expect(readGate(result.cookie, row(), secret)).toEqual({ email });
  });

  it("refuses a bad email without counting a password miss", async () => {
    for (let i = 0; i < PASSWORD_MISS_LIMIT; i++) {
      expect(await pass({ email: "nope", password: "secret1" })).toEqual({
        ok: false,
        error: "Enter a full email address.",
      });
    }
    expect(
      (await pass({ email: "guest@customer.com", password: "secret1" })).ok,
    ).toBe(true);
  });
});

describe("passGate with the email gate only", () => {
  it("works as before: no password asked", async () => {
    setLinkOptions(db, linkId, { requireEmail: true });
    const result = await pass({ email: "guest@customer.com" });
    if (!result.ok || !result.cookie) return fail();
    expect(readGate(result.cookie, row(), secret)).toEqual({
      email: "guest@customer.com",
    });
  });
});

describe("passGate when the link has no gate (anymore)", () => {
  it("lets the viewer in without a cookie and records nothing", async () => {
    expect(await pass({ password: "whatever" })).toEqual({
      ok: true,
      cookie: null,
      linkName: "kve-pitch",
    });
    expect(visits()).toEqual([]);
  });
});

describe("passGate on a link that is not there", () => {
  it("says it is not active", async () => {
    expect(
      await passGate(db, secret, "nope", { password: "secret1" }, client, NOW),
    ).toEqual({ ok: false, error: "This link is not active" });
  });
});
