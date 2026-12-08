import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import { deleteDeck } from "@/db/decks";
import { createLink, renameLink, revokeLink, setLinkOptions } from "@/db/links";
import { user } from "@/db/schema";
import { createTestDb } from "@/db/test-db";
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

const load = (opts: { gate?: string; requested?: string } = {}) =>
  loadPublicView(db, secret, "kve-pitch", {
    gate: opts.gate,
    requested: opts.requested,
    now: NOW,
  });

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
    expect(load()).toEqual({ kind: "gate", title: "Pitch", ownerName: "Olga" });
    expect(load({ gate: signGate(linkId, secret) }).kind).toBe("view");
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

  it("links the download when the link allows it", () => {
    setLinkOptions(db, linkId, { allowDownload: true });
    const page = load();
    expect(page.kind === "view" && page.data.links.download).toBe(
      "/s/kve-pitch/download?v=2",
    );
  });
});
