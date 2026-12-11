import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import { createDeck } from "@/db/decks";
import { emailOutbox, user } from "@/db/schema";
import { listShares, setShare } from "@/db/shares";
import { createTestDb } from "@/db/test-db";
import { setMailSetting } from "./mail/settings";
import { type ShareActor, shareChange, shareView } from "./share-change";

let db: Db;
let deckId: string;

const owner: ShareActor = { id: "owner", role: "member" };
const admin: ShareActor = { id: "owner", role: "admin" };

function addUser(id: string, name = id) {
  db.insert(user)
    .values({ id, name, email: `${id}@example.com`, status: "active" })
    .run();
}

function userCount() {
  return db.select().from(user).all().length;
}

beforeEach(() => {
  db = createTestDb();
  addUser("owner", "Olga");
  addUser("viewer", "Vic");
  addUser("uploader", "Uma");
  addUser("stranger", "");
  addUser("b", "Bea");
  deckId = createDeck(db, {
    ownerId: "owner",
    title: "Pitch",
    kind: "html",
    version: {
      originalName: "pitch.html",
      kind: "html",
      sizeBytes: 1,
      sha256: "x",
    },
  }).deck.id;
  setShare(db, deckId, "viewer", "view");
  setShare(db, deckId, "uploader", "upload");
});

describe("shareChange by the owner", () => {
  it("shares with a person and names them", () => {
    expect(
      shareChange(db, owner, deckId, {
        kind: "set",
        userId: "b",
        access: "view",
      }),
    ).toEqual({ ok: true, message: "Shared with Bea" });
  });

  it("names a person without a name by email", () => {
    expect(
      shareChange(db, owner, deckId, {
        kind: "set",
        userId: "stranger",
        access: "view",
      }),
    ).toEqual({ ok: true, message: "Shared with stranger@example.com" });
  });

  it("says the access changed for an existing share", () => {
    expect(
      shareChange(db, owner, deckId, {
        kind: "set",
        userId: "viewer",
        access: "upload",
      }),
    ).toEqual({ ok: true, message: "Access changed" });
  });

  it("removes a share", () => {
    expect(
      shareChange(db, owner, deckId, { kind: "remove", userId: "viewer" }),
    ).toEqual({ ok: true, message: "Access removed" });
    expect(listShares(db, deckId).map((s) => s.userId)).toEqual(["uploader"]);
  });

  it("explains a refused share", () => {
    expect(
      shareChange(db, owner, deckId, {
        kind: "set",
        userId: "owner",
        access: "view",
      }),
    ).toEqual({ ok: false, error: "You own this deck already." });
  });
});

describe("shareChange with a forged access", () => {
  it("refuses an access that is not view or upload", () => {
    const forged = "admin" as "view";
    for (const change of [
      { kind: "set", userId: "b", access: forged },
      { kind: "invite", email: "new@example.com", access: forged },
    ] as const) {
      expect(shareChange(db, admin, deckId, change)).toEqual({
        ok: false,
        error: "Choose Can view or Can upload versions.",
      });
    }
    expect(listShares(db, deckId).map((s) => s.userId)).toEqual([
      "uploader",
      "viewer",
    ]);
  });
});

describe("shareChange by someone else", () => {
  it.each([
    ["viewer", "Only the owner can share this deck."],
    ["uploader", "Only the owner can share this deck."],
    ["stranger", "This deck is gone, or you cannot change it."],
  ])("refuses %s and changes nothing", (id, error) => {
    const before = listShares(db, deckId);
    const actor: ShareActor = { id, role: "member" };

    for (const change of [
      { kind: "set", userId: "b", access: "view" },
      { kind: "remove", userId: "viewer" },
      { kind: "invite", email: "new@example.com", access: "view" },
    ] as const) {
      expect(shareChange(db, actor, deckId, change)).toEqual({
        ok: false,
        error,
      });
    }
    expect(listShares(db, deckId)).toEqual(before);
  });
});

describe("shareChange invite", () => {
  it("lets an admin owner invite and share", () => {
    expect(
      shareChange(db, admin, deckId, {
        kind: "invite",
        email: "New@Example.com",
        access: "view",
      }),
    ).toEqual({ ok: true, message: "Shared with new@example.com" });
  });

  it("refuses a member and adds no user", () => {
    const before = userCount();

    expect(
      shareChange(db, owner, deckId, {
        kind: "invite",
        email: "new@example.com",
        access: "view",
      }),
    ).toEqual({ ok: false, error: "Only an admin can invite people." });
    expect(userCount()).toBe(before);
  });

  it("explains a bad email", () => {
    expect(
      shareChange(db, admin, deckId, {
        kind: "invite",
        email: "nope",
        access: "view",
      }),
    ).toEqual({ ok: false, error: "Enter a valid email address" });
  });
});

describe("shareView", () => {
  it("gives the owner the dialog data", () => {
    expect(shareView(db, admin, deckId, "http://x/sign-in")).toEqual({
      owner: { name: "Olga", email: "owner@example.com" },
      shares: listShares(db, deckId),
      candidates: [
        { userId: "b", name: "Bea", email: "b@example.com" },
        { userId: "stranger", name: "", email: "stranger@example.com" },
      ],
      canInvite: true,
      signInUrl: "http://x/sign-in",
    });
  });

  it("gives the sign-in link only to an admin", () => {
    expect(shareView(db, owner, deckId, "http://x/sign-in")).toMatchObject({
      canInvite: false,
      signInUrl: null,
    });
  });

  it("gives nothing to anyone else", () => {
    expect(
      shareView(db, { id: "uploader", role: "admin" }, deckId, "u"),
    ).toBeNull();
  });
});

describe("shareChange emails", () => {
  beforeEach(() => {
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

  const outbox = () => db.select().from(emailOutbox).all();
  const shareWithBea = () =>
    shareChange(db, owner, deckId, {
      kind: "set",
      userId: "b",
      access: "view",
    });

  it("emails a person a new share with a link to the deck", () => {
    expect(shareWithBea()).toEqual({
      ok: true,
      message: "Shared with Bea and emailed",
    });
    expect(outbox()).toHaveLength(1);
    expect(outbox()[0]).toMatchObject({
      kind: "share",
      to: "b@example.com",
      subject: "Olga shared “Pitch” with you",
    });
    expect(outbox()[0].text).toContain(`http://localhost:3917/decks/${deckId}`);
  });

  it("sends nothing when only the access changes", () => {
    expect(
      shareChange(db, owner, deckId, {
        kind: "set",
        userId: "viewer",
        access: "upload",
      }),
    ).toEqual({ ok: true, message: "Access changed" });
    expect(outbox()).toHaveLength(0);
  });

  it("emails an invited person a link to the sign-in page", () => {
    expect(
      shareChange(db, admin, deckId, {
        kind: "invite",
        email: "new@example.com",
        access: "view",
      }),
    ).toEqual({ ok: true, message: "Shared with new@example.com and emailed" });
    expect(outbox()).toHaveLength(1);
    expect(outbox()[0].to).toBe("new@example.com");
    expect(outbox()[0].text).toContain("http://localhost:3917/sign-in");
  });

  it("sends a pending invitee the sign-in link", () => {
    db.insert(user)
      .values({ id: "p", name: "", email: "p@example.com", status: "invited" })
      .run();
    shareChange(db, owner, deckId, {
      kind: "set",
      userId: "p",
      access: "view",
    });
    expect(outbox()[0].text).toContain("http://localhost:3917/sign-in");
    expect(outbox()[0].text).not.toContain("/decks/");
  });

  it("sends nothing when an invite hits an existing share", () => {
    shareChange(db, admin, deckId, {
      kind: "invite",
      email: "viewer@example.com",
      access: "upload",
    });
    expect(outbox()).toHaveLength(0);
  });

  it("keeps today's messages and sends nothing while SMTP is off", () => {
    vi.stubEnv("SMTP_HOST", "");
    expect(shareWithBea()).toEqual({ ok: true, message: "Shared with Bea" });
    expect(outbox()).toHaveLength(0);
  });

  const inviteNew = () =>
    shareChange(db, admin, deckId, {
      kind: "invite",
      email: "new@example.com",
      access: "view",
    });

  it("does not email an invited person when Invites is off", () => {
    setMailSetting(db, "invite", false);
    expect(inviteNew()).toEqual({
      ok: true,
      message: "Shared with new@example.com",
    });
    expect(outbox()).toHaveLength(0);
  });

  it("emails an invited person when only Shared decks is off", () => {
    setMailSetting(db, "share", false);
    expect(inviteNew()).toEqual({
      ok: true,
      message: "Shared with new@example.com and emailed",
    });
    expect(outbox()).toHaveLength(1);
    expect(outbox()[0].kind).toBe("share");
  });

  it("does not email an active user when Shared decks is off", () => {
    setMailSetting(db, "share", false);
    expect(shareWithBea()).toEqual({ ok: true, message: "Shared with Bea" });
    expect(outbox()).toHaveLength(0);
  });

  it("still shares when the email cannot be queued", () => {
    vi.stubEnv("APP_URL", "");
    expect(shareWithBea()).toEqual({ ok: true, message: "Shared with Bea" });
    expect(listShares(db, deckId).map((s) => s.userId)).toContain("b");
  });
});
