import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import { emailOutbox } from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import { emailInvite } from "./index";

let db: Db;

beforeEach(() => {
  db = createTestDb();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("SMTP_HOST", "mail.example.com");
  vi.stubEnv("SMTP_FROM", "dv@example.com");
  vi.stubEnv("APP_URL", "http://localhost:3917");
  vi.stubEnv("AUTH_SECRET", "x".repeat(32));
  vi.stubEnv("OIDC_ISSUER", "http://localhost:8917/default");
  vi.stubEnv("OIDC_CLIENT_ID", "deckview");
  vi.stubEnv("OIDC_CLIENT_SECRET", "secret");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const input = { to: "new@example.com", inviterName: "Diego" };

describe("emailInvite", () => {
  it("queues one invite with the sign-in link", () => {
    expect(emailInvite(db, input)).toBe(true);
    const rows = db.select().from(emailOutbox).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      kind: "invite",
      to: "new@example.com",
      subject: "Diego invited you to DeckView",
    });
    expect(rows[0].text).toContain("http://localhost:3917/sign-in");
  });

  it("queues nothing while SMTP is off", () => {
    vi.stubEnv("SMTP_HOST", "");
    expect(emailInvite(db, input)).toBe(false);
    expect(db.select().from(emailOutbox).all()).toHaveLength(0);
  });

  it("returns false without throwing when the database fails", () => {
    db.$client.close();
    expect(emailInvite(db, input)).toBe(false);
  });

  it("returns false without throwing when APP_URL is unset", () => {
    vi.stubEnv("APP_URL", "");
    expect(emailInvite(db, input)).toBe(false);
  });
});
