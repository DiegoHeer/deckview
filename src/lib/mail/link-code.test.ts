import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import { emailOutbox } from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import { emailLinkCode } from "./index";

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

const input = {
  to: "viewer@example.com",
  linkId: "link-1",
  deckTitle: "Q4",
  code: "482913",
};

describe("emailLinkCode", () => {
  it("queues one code email for the link", () => {
    expect(emailLinkCode(db, input)).toBe(true);
    const rows = db.select().from(emailOutbox).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      kind: "link_code",
      refKey: "link-1",
      to: "viewer@example.com",
    });
    expect(rows[0].subject.startsWith("482913 ")).toBe(true);
  });

  it("queues nothing while SMTP is off", () => {
    vi.stubEnv("SMTP_HOST", "");
    expect(emailLinkCode(db, input)).toBe(false);
    expect(db.select().from(emailOutbox).all()).toHaveLength(0);
  });
});
