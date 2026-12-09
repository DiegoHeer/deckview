import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import { insertThread } from "@/db/comments";
import { listVersions } from "@/db/decks";
import { deckShare, user } from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import { writerColour } from "@/lib/comments/colours";
import { verifyDeckToken } from "@/lib/deck-token";
import type { ConvertPptx } from "@/lib/upload/pptx";
import { storeUpload } from "@/lib/upload/store";
import { makeZip } from "@/lib/upload/test-zip";
import { loadViewer } from "./load";

const secret = "s".repeat(32);
let db: Db;
let deckId: string;
let dir: string;

function addUser(id: string, role: "admin" | "member" = "member") {
  db.insert(user)
    .values({ id, name: id, email: `${id}@example.com`, role })
    .run();
}

const convertPptx: ConvertPptx = async (_input, output) => {
  writeFileSync(output, "%PDF-1.7");
};

async function upload(name: string, id?: string) {
  const bytes = name.endsWith(".pptx")
    ? makeZip([{ name: "ppt/presentation.xml", data: "<p/>" }])
    : Buffer.from("<p>x</p>");
  const file = { name, bytes };
  return storeUpload(
    db,
    { userId: "owner", file, deckId: id },
    { convertPptx },
  );
}

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "deckview-load-"));
  vi.stubEnv("DATA_DIR", dir);
  db = createTestDb();
  for (const id of ["owner", "up", "viewer", "stranger"]) addUser(id);
  addUser("boss", "admin");
  deckId = (await upload("Pitch.html")).deck.id;
  await upload("Pitch.html", deckId);
  db.insert(deckShare)
    .values([
      { deckId, userId: "up", access: "upload" },
      { deckId, userId: "viewer", access: "view" },
    ])
    .run();
});

describe("loadViewer", () => {
  it("opens for the owner and both kinds of share", () => {
    expect(loadViewer(db, secret, deckId, "owner", undefined)?.access).toBe(
      "owner",
    );
    expect(loadViewer(db, secret, deckId, "up", undefined)?.access).toBe(
      "upload",
    );
    expect(loadViewer(db, secret, deckId, "viewer", undefined)?.access).toBe(
      "view",
    );
  });

  it("is null for a stranger, the admin and a missing deck", () => {
    expect(loadViewer(db, secret, deckId, "stranger", undefined)).toBeNull();
    expect(loadViewer(db, secret, deckId, "boss", undefined)).toBeNull();
    expect(loadViewer(db, secret, "missing", "owner", undefined)).toBeNull();
  });

  it("shows the requested version, else the current one", () => {
    const shown = (requested?: string) =>
      loadViewer(db, secret, deckId, "owner", requested)?.shown;
    expect(shown("1")).toBe(1);
    for (const requested of ["9", "x", "1.0", undefined]) {
      expect(shown(requested)).toBe(2);
    }
    const data = loadViewer(db, secret, deckId, "owner", "1");
    expect(data?.current).toBe(2);
    expect(data?.versions.map((v) => v.number)).toEqual([2, 1]);
    expect(data?.title).toBe("Pitch");
    expect(data?.ownerName).toBe("owner");
  });

  it("gives the team links for the shown version", () => {
    expect(loadViewer(db, secret, deckId, "viewer", "1")?.links).toEqual({
      home: `/decks/${deckId}`,
      download: `/api/decks/${deckId}/versions/1/download`,
      versions: true,
      publicBy: null,
      remote: "/api/remote/rooms",
    });
  });

  it("shows an html deck as a site, with a token for the shown version", () => {
    const data = loadViewer(db, secret, deckId, "owner", "1");
    expect(data?.stage.show).toBe("site");
    const match = data?.stage.src?.match(/^\/d\/([^/]+)\/index\.html$/);
    expect(match).toBeTruthy();
    const v1 = listVersions(db, deckId).find((v) => v.number === 1);
    expect(verifyDeckToken(match?.[1] ?? "", secret)).toBe(v1?.id);
  });

  it("shows a pptx deck as its pdf", async () => {
    const { deck } = await upload("Slides.pptx");
    const data = loadViewer(db, secret, deck.id, "owner", undefined);
    expect(data?.kind).toBe("pptx");
    expect(data?.stage.show).toBe("pdf");
    expect(data?.stage.src).toMatch(/^\/d\/[^/]+\/deck\.pdf$/);
  });

  it("lists the slides of a photos deck in name order", async () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const zip = makeZip(
      ["c.png", "a.png", "b.png"].map((name) => ({ name, data: png })),
    );
    const { deck } = await storeUpload(db, {
      userId: "owner",
      file: { name: "Pics.zip", bytes: zip },
    });
    const stage = loadViewer(db, secret, deck.id, "owner", undefined)?.stage;
    expect(stage?.show).toBe("images");
    const files = stage?.slides?.map((url) =>
      url.split("/").slice(-2).join("/"),
    );
    expect(files).toEqual([
      "slides/0001.png",
      "slides/0002.png",
      "slides/0003.png",
    ]);
    expect(stage?.src).toBe(stage?.slides?.[0]);
  });

  it("has no slides for a photos version without its folder", async () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const { deck, version } = await storeUpload(db, {
      userId: "owner",
      file: {
        name: "Pics.zip",
        bytes: makeZip([{ name: "a.png", data: png }]),
      },
    });
    rmSync(join(dir, dirname(version.filePath), "slides"), { recursive: true });
    const stage = loadViewer(db, secret, deck.id, "owner", undefined)?.stage;
    expect(stage).toEqual({ show: "images", src: null, slides: [] });
  });

  it("gives the team comment access and no open comment", () => {
    const data = loadViewer(db, secret, deckId, "owner", undefined);
    expect(data?.comments).toEqual({
      mode: "team",
      colour: writerColour({ userId: "owner" }),
    });
    expect(data?.openComment).toBeNull();
  });

  it("opens the version of a requested comment thread", () => {
    const v1 = listVersions(db, deckId).find((v) => v.number === 1);
    const thread = insertThread(
      db,
      { kind: "user", userId: "owner", access: "owner" },
      deckId,
      v1?.id ?? "",
      { slideKey: "1", slideIndex: 0, x: 0.1, y: 0.2, w: null, h: null },
      "Look",
    );
    const data = loadViewer(
      db,
      secret,
      deckId,
      "owner",
      undefined,
      undefined,
      thread.id,
    );
    expect(data?.shown).toBe(1);
    expect(data?.openComment).toBe(thread.id);
  });

  it("ignores an unknown comment id", () => {
    const data = loadViewer(
      db,
      secret,
      deckId,
      "owner",
      undefined,
      undefined,
      "nope",
    );
    expect(data?.shown).toBe(2);
    expect(data?.openComment).toBeNull();
  });

  it("has no pdf link for a pptx version without a pdf", async () => {
    const { deck, version } = await upload("Slides.pptx");
    rmSync(join(dir, dirname(version.filePath), "render"), { recursive: true });
    const data = loadViewer(db, secret, deck.id, "owner", undefined);
    expect(data?.stage).toEqual({ show: "pdf", src: null });
  });
});
