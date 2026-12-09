import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import { insertThread } from "@/db/comments";
import { deleteDeck, listVersions } from "@/db/decks";
import {
  createLink,
  findLinkByName,
  renameLink,
  revokeLink,
  setLinkOptions,
  setLinkPassword,
} from "@/db/links";
import { deckVersion, user } from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import { writerColour } from "@/lib/comments/colours";
import type { ConvertPptx } from "@/lib/upload/pptx";
import { storeUpload } from "@/lib/upload/store";
import { signGate } from "./link-gate";
import { loadPublicView } from "./public-view";

const secret = "s".repeat(32);
const NOW = Date.UTC(2026, 11, 8);
let db: Db;
let deckId: string;
let linkId: string;

const convertPptx: ConvertPptx = async (_input, output) => {
  writeFileSync(output, "%PDF-1.7");
};

async function upload(id?: string) {
  const file = { name: "Pitch.html", bytes: Buffer.from("<p>x</p>") };
  return storeUpload(
    db,
    { userId: "owner", file, deckId: id },
    { convertPptx },
  );
}

const VISITOR = "11111111-1111-4111-8111-111111111111";

const load = (
  opts: {
    gate?: string;
    requested?: string;
    comment?: string;
    visitor?: string;
  } = {},
) =>
  loadPublicView(db, secret, "kve-pitch", {
    ...opts,
    now: NOW,
  });

function row() {
  const link = findLinkByName(db, "kve-pitch");
  if (!link) throw new Error("no link");
  return link;
}

beforeEach(async () => {
  vi.stubEnv("DATA_DIR", mkdtempSync(join(tmpdir(), "deckview-public-")));
  db = createTestDb();
  db.insert(user)
    .values({ id: "owner", name: "Olga", email: "owner@example.com" })
    .run();
  deckId = (await upload()).deck.id;
  await upload(deckId);
  linkId = createLink(db, deckId).id;
  renameLink(db, linkId, "kve-pitch");
});

describe("loadPublicView", () => {
  it("is missing for an unknown name", () => {
    expect(
      loadPublicView(db, secret, "nope", {
        gate: undefined,
        requested: undefined,
      }),
    ).toEqual({ kind: "missing" });
  });

  it("is inactive after a revoke", () => {
    revokeLink(db, linkId);
    expect(load()).toEqual({ kind: "inactive", reason: "revoked" });
  });

  it("is inactive after the deck is deleted", () => {
    deleteDeck(db, deckId);
    expect(load()).toEqual({ kind: "inactive", reason: "revoked" });
  });

  it("is inactive after the expiry date", () => {
    setLinkOptions(db, linkId, { expiresAt: new Date(NOW - 1) });
    expect(load()).toEqual({ kind: "inactive", reason: "expired" });
  });

  it("asks for an email when the gate is on, until the cookie is there", () => {
    setLinkOptions(db, linkId, { requireEmail: true });
    expect(load()).toEqual({
      kind: "gate",
      title: "Pitch",
      ownerName: "Olga",
      ask: { email: true, password: false, verify: false },
    });
    expect(load({ gate: signGate(row(), secret, null) }).kind).toBe("view");
  });

  it("asks for a verified email when the link verifies it", () => {
    setLinkOptions(db, linkId, { requireEmail: true, verifyEmail: true });
    expect(load()).toMatchObject({
      kind: "gate",
      ask: { email: true, password: false, verify: true },
    });
  });

  it("asks for only a password on a password-only link", () => {
    setLinkPassword(db, linkId, "scrypt$a$b");
    expect(load()).toMatchObject({
      kind: "gate",
      ask: { email: false, password: true },
    });
    const page = load({ gate: signGate(row(), secret, null) });
    expect(page.kind === "view" && page.gated).toBe(true);
  });

  it("asks for both when both gates are on", () => {
    setLinkOptions(db, linkId, { requireEmail: true });
    setLinkPassword(db, linkId, "scrypt$a$b");
    expect(load()).toMatchObject({ ask: { email: true, password: true } });
  });

  it("asks again after the password changes", () => {
    setLinkPassword(db, linkId, "scrypt$a$b");
    const old = signGate(row(), secret, null);
    setLinkPassword(db, linkId, "scrypt$c$d");
    expect(load({ gate: old }).kind).toBe("gate");
  });

  it("shows the newest version, read-only, with public links", () => {
    const page = load();
    expect(page.kind).toBe("view");
    if (page.kind !== "view") return;
    expect(page.linkId).toBe(linkId);
    expect(page.gated).toBe(false);
    expect(page.data).toMatchObject({
      access: "view",
      shown: 2,
      links: {
        home: "/s/kve-pitch",
        download: null,
        versions: false,
        publicBy: "Olga",
        remote: "/s/kve-pitch/remote",
      },
    });
  });

  it("shows an older version only when the link allows it", () => {
    const shown = () => {
      const page = load({ requested: "1" });
      return page.kind === "view" ? page.data.shown : null;
    };
    expect(shown()).toBe(2);
    setLinkOptions(db, linkId, { allowOldVersions: true });
    expect(shown()).toBe(1);
  });

  it("sends only the shown version when old versions are off", () => {
    const page = load();
    if (page.kind !== "view") throw new Error(page.kind);
    expect(page.data.versions.map((v) => v.number)).toEqual([2]);
  });

  it("ignores a requested old version and still sends only the current one", () => {
    const page = load({ requested: "1" });
    if (page.kind !== "view") throw new Error(page.kind);
    expect(page.data.versions.map((v) => v.number)).toEqual([2]);
  });

  it("never sends a version note", () => {
    db.update(deckVersion).set({ note: "internal: price not final" }).run();
    setLinkOptions(db, linkId, { allowOldVersions: true });
    const page = load();
    if (page.kind !== "view") throw new Error(page.kind);
    expect(page.data.versions.map((v) => v.note)).toEqual([null, null]);
  });

  it("sends every version, without uploader names, when old versions are on", () => {
    setLinkOptions(db, linkId, { allowOldVersions: true });
    const page = load({ requested: "1" });
    if (page.kind !== "view") throw new Error(page.kind);
    expect(page.data.shown).toBe(1);
    expect(page.data.versions.map((v) => v.number)).toEqual([2, 1]);
    expect(page.data.versions.map((v) => v.uploaderName)).toEqual([null, null]);
  });

  it("has no comments unless the link asks for email and allows comments", () => {
    const comments = () => {
      const page = load({ gate: signGate(row(), secret, "jan@x.com") });
      return page.kind === "view" ? page.data.comments : "no view";
    };
    expect(comments()).toBeNull();
    setLinkOptions(db, linkId, { requireEmail: true });
    expect(comments()).toBeNull();
    setLinkOptions(db, linkId, { allowComments: true });
    expect(comments()).toEqual({
      mode: "guest",
      link: "kve-pitch",
      email: "jan@x.com",
      verified: false,
      colour: writerColour({ email: "jan@x.com" }),
    });
  });

  it("asks a guest with a gate cookie without email to pass the gate again", () => {
    setLinkOptions(db, linkId, { requireEmail: true, allowComments: true });
    const page = load({ gate: signGate(row(), secret, null) });
    expect(page.kind === "view" && page.data.comments).toEqual({
      mode: "regate",
      link: "kve-pitch",
    });
  });

  it("links the download when the link allows it", () => {
    setLinkOptions(db, linkId, { allowDownload: true });
    const page = load();
    expect(page.kind === "view" && page.data.links.download).toBe(
      "/s/kve-pitch/download?v=2",
    );
  });

  describe("?comment=", () => {
    const spot = {
      slideKey: "1",
      slideIndex: 0,
      x: 0.1,
      y: 0.2,
      w: null,
      h: null,
    };

    function openComment(id: string, visitor = VISITOR) {
      const page = load({
        gate: signGate(row(), secret, "jan@x.com"),
        comment: id,
        visitor,
      });
      return page.kind === "view" ? page.data.openComment : "no view";
    }

    function startThread(version: number, byGuest: boolean, verified = false) {
      const versionId = listVersions(db, deckId).find(
        (v) => v.number === version,
      )?.id;
      if (!versionId) throw new Error("no version");
      const actor = byGuest
        ? ({
            kind: "guest",
            email: "jan@x.com",
            verified,
            visitorId: VISITOR,
            linkId,
          } as const)
        : ({
            kind: "user",
            userId: "owner",
            access: "owner",
          } as const);
      return insertThread(db, actor, deckId, versionId, spot, "Hi").id;
    }

    beforeEach(() => {
      setLinkOptions(db, linkId, { requireEmail: true, allowComments: true });
    });

    it("opens the guest's own thread", () => {
      expect(openComment(startThread(2, true))).toBeTruthy();
    });

    it("stays shut for a team thread the guest cannot see", () => {
      expect(openComment(startThread(2, false))).toBeNull();
    });

    it("stays shut without the visitor cookie or for an unknown id", () => {
      expect(openComment(startThread(2, true), "")).toBeNull();
      expect(openComment("nope")).toBeNull();
    });

    it("opens a verified guest's thread on a new device, without the cookie", () => {
      setLinkOptions(db, linkId, { verifyEmail: true });
      expect(openComment(startThread(2, true, true), "")).toBeTruthy();
    });

    it("stays shut for a verified guest's thread when the writer was not verified", () => {
      setLinkOptions(db, linkId, { verifyEmail: true });
      expect(openComment(startThread(2, true, false), "")).toBeNull();
    });

    it("stays shut for an older version the link does not show", () => {
      expect(openComment(startThread(1, true))).toBeNull();
    });

    it("opens an older version when the link allows it", () => {
      setLinkOptions(db, linkId, { allowOldVersions: true });
      const page = load({
        gate: signGate(row(), secret, "jan@x.com"),
        comment: startThread(1, true),
        visitor: VISITOR,
      });
      expect(page.kind === "view" && page.data.shown).toBe(1);
    });
  });
});
