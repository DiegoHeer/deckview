import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import { createDeck, deleteDeck } from "@/db/decks";
import { createLink } from "@/db/links";
import { deck, emailOutbox, publicLink, user } from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import { logger } from "@/lib/log";
import { queueLinkOpened } from "./index";

const MIN = 60_000;
const now = new Date("2026-12-08T12:00:00Z");
const at = (ms: number) => new Date(now.getTime() + ms);

let db: Db;
let deckId: string;
let linkId: string;

function rows() {
  return db.select().from(emailOutbox).all();
}

beforeEach(() => {
  db = createTestDb();
  vi.spyOn(logger("mail"), "error");
  vi.stubEnv("SMTP_HOST", "mail.example.com");
  vi.stubEnv("SMTP_FROM", "dv@example.com");
  vi.stubEnv("APP_URL", "http://localhost:3917");
  vi.stubEnv("AUTH_SECRET", "x".repeat(32));
  vi.stubEnv("OIDC_ISSUER", "http://localhost:8917/default");
  vi.stubEnv("OIDC_CLIENT_ID", "deckview");
  vi.stubEnv("OIDC_CLIENT_SECRET", "secret");
  db.insert(user)
    .values({ id: "owner", name: "Olga", email: "owner@example.com" })
    .run();
  deckId = createDeck(db, {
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
  linkId = createLink(db, deckId, () => "brave-otter").id;
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("queueLinkOpened", () => {
  it("queues one alert to the deck owner", () => {
    expect(
      queueLinkOpened(db, { linkId, viewerEmail: "anna@acme.com" }, now),
    ).toBe(true);
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toMatchObject({
      kind: "link_opened",
      to: "owner@example.com",
      refKey: linkId,
      subject: "anna@acme.com opened “Pitch”",
    });
    expect(rows()[0].text).toContain("Your link “brave-otter” was opened.");
    expect(rows()[0].text).toContain(`http://localhost:3917/decks/${deckId}`);
  });

  it("uses the link label when it has one", () => {
    db.update(publicLink)
      .set({ label: "For Acme" })
      .where(eq(publicLink.id, linkId))
      .run();
    queueLinkOpened(db, { linkId, viewerEmail: null }, now);
    expect(rows()[0].text).toContain("Your link “For Acme” was opened.");
  });

  it("sends at most one alert per link every 15 minutes", () => {
    const input = { linkId, viewerEmail: null };
    expect(queueLinkOpened(db, input, now)).toBe(true);
    expect(queueLinkOpened(db, input, at(MIN))).toBe(false);
    expect(queueLinkOpened(db, input, at(14 * MIN))).toBe(false);
    expect(rows()).toHaveLength(1);
    expect(queueLinkOpened(db, input, at(16 * MIN))).toBe(true);
    expect(rows()).toHaveLength(2);
  });

  it("guards each link on its own", () => {
    const other = createLink(db, deckId, () => "calm-heron").id;
    expect(queueLinkOpened(db, { linkId, viewerEmail: null }, now)).toBe(true);
    expect(queueLinkOpened(db, { linkId: other, viewerEmail: null }, now)).toBe(
      true,
    );
  });

  it("queues nothing for a deleted deck", () => {
    deleteDeck(db, deckId);
    expect(queueLinkOpened(db, { linkId, viewerEmail: null }, now)).toBe(false);
    expect(rows()).toHaveLength(0);
  });

  it("queues nothing for an orphaned deck", () => {
    db.update(deck).set({ ownerId: null }).where(eq(deck.id, deckId)).run();
    expect(queueLinkOpened(db, { linkId, viewerEmail: null }, now)).toBe(false);
  });

  it("queues nothing for an unknown link", () => {
    expect(
      queueLinkOpened(db, { linkId: "nope", viewerEmail: null }, now),
    ).toBe(false);
  });

  it("queues nothing while SMTP is off", () => {
    vi.stubEnv("SMTP_HOST", "");
    expect(queueLinkOpened(db, { linkId, viewerEmail: null }, now)).toBe(false);
    expect(rows()).toHaveLength(0);
  });

  it("returns false without throwing when APP_URL is unset", () => {
    vi.stubEnv("APP_URL", "");
    expect(queueLinkOpened(db, { linkId, viewerEmail: null }, now)).toBe(false);
    expect(logger("mail").error).toHaveBeenCalled();
  });

  it("returns false without throwing when the database fails", () => {
    db.$client.close();
    expect(queueLinkOpened(db, { linkId, viewerEmail: null }, now)).toBe(false);
    expect(logger("mail").error).toHaveBeenCalled();
  });
});
