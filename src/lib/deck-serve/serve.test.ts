import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import { deleteDeck, restoreVersion } from "@/db/decks";
import { user } from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import { signDeckToken } from "@/lib/deck-token";
import type { ConvertPptx } from "@/lib/upload/pptx";
import { storeUpload } from "@/lib/upload/store";
import { makeZip } from "@/lib/upload/test-zip";
import { serveDeckFile } from "./serve";

const secret = "s".repeat(32);
const SANDBOX = "sandbox allow-scripts allow-popups allow-forms";
const pptx = makeZip([{ name: "ppt/presentation.xml", data: "<p/>" }]);
let db: Db;

const PDF = "%PDF-1.7 slides";
const convertPptx: ConvertPptx = async (_input, output) => {
  writeFileSync(output, PDF);
};

async function upload(name: string, bytes: Uint8Array, deckId?: string) {
  const file = { name, bytes };
  return storeUpload(db, { userId: "owner", file, deckId }, { convertPptx });
}

function get(versionId: string, path: string[], now?: number) {
  const token = signDeckToken(versionId, secret, now);
  return serveDeckFile(db, secret, token, path, now);
}

beforeEach(() => {
  vi.stubEnv("DATA_DIR", mkdtempSync(join(tmpdir(), "deckview-serve-")));
  db = createTestDb();
  db.insert(user)
    .values({ id: "owner", name: "owner", email: "owner@example.com" })
    .run();
});

describe("serveDeckFile", () => {
  it("serves the html page with the sandbox headers", async () => {
    const { version } = await upload("a.html", Buffer.from("<h1>One</h1>"));
    const now = Date.now();
    const res = get(version.id, ["index.html"], now);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(res.headers.get("content-security-policy")).toBe(SANDBOX);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    const body = await res.text();
    expect(body).toContain("<h1>One</h1>");
    const token = signDeckToken(version.id, secret, now);
    expect(body).toContain(`<script src="/d/${token}/__dv/nav.js"></script>`);
    expect(body).toContain("<style>#hint{display:none!important}</style>");
  });

  it("serves the nav script", async () => {
    const { version } = await upload("a.html", Buffer.from("<p>x</p>"));
    const res = get(version.id, ["__dv", "nav.js"]);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/javascript");
    expect(res.headers.get("content-security-policy")).toBe(SANDBOX);
    const script = await res.text();
    expect(script).toContain("dv:slide");
    expect(() => new Function(script)).not.toThrow();
  });

  it("serves the capture library", async () => {
    const { version } = await upload("a.html", Buffer.from("<p>x</p>"));
    const res = get(version.id, ["__dv", "capture.js"]);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/javascript");
    expect(res.headers.get("content-security-policy")).toBe(SANDBOX);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(await res.text()).toContain("window.snapdom");
  });

  it("does not serve the capture library for a bad token", async () => {
    const res = serveDeckFile(db, secret, "bad", ["__dv", "capture.js"]);
    expect(res.status).toBe(404);
  });

  it("serves zip assets unchanged", async () => {
    const zip = makeZip([
      { name: "index.html", data: "<p>x</p>" },
      { name: "css/a.css", data: "h1{color:red}" },
    ]);
    const { version } = await upload("a.zip", zip);
    const res = get(version.id, ["css", "a.css"]);
    expect(res.headers.get("content-type")).toBe("text/css; charset=utf-8");
    expect(await res.text()).toBe("h1{color:red}");
  });

  it("answers 404 with the sandbox header for bad tokens", async () => {
    const { version } = await upload("a.html", Buffer.from("<p>x</p>"));
    const token = signDeckToken(version.id, secret);
    const tampered = `${token.slice(0, -2)}xx`;
    const later = Date.now() + 43_200_000;
    for (const res of [
      serveDeckFile(db, secret, tampered, ["index.html"]),
      serveDeckFile(db, secret, token, ["index.html"], later),
      serveDeckFile(db, secret, "garbage", ["index.html"]),
    ]) {
      expect(res.status).toBe(404);
      expect(res.headers.get("content-security-policy")).toBe(SANDBOX);
    }
  });

  it("gives a folder's index page a base for its relative links", async () => {
    const zip = makeZip([
      { name: "index.html", data: "<p>x</p>" },
      { name: "my sub/index.html", data: "<head></head><p>sub</p>" },
    ]);
    const { version } = await upload("a.zip", zip);
    const token = signDeckToken(version.id, secret);
    const body = await get(version.id, ["my sub"]).text();
    expect(body).toContain(`<head><base href="/d/${token}/my%20sub/">`);
    const direct = await get(version.id, ["my sub", "index.html"]).text();
    expect(direct).not.toContain("<base");
  });

  it("passes a non-UTF-8 page through byte for byte", async () => {
    const page = Buffer.from("<p>caf\xe9</p></body>", "latin1");
    const { version } = await upload("a.html", page);
    const res = get(version.id, ["index.html"]);
    expect(res.headers.get("content-type")).toBe("text/html");
    const bytes = Buffer.from(await res.arrayBuffer());
    expect(bytes.subarray(0, 9)).toEqual(page.subarray(0, 9));
  });

  it("does not let a 404 be cached", async () => {
    const { version } = await upload("a.html", Buffer.from("<p>x</p>"));
    expect(get(version.id, ["nope.html"]).headers.get("cache-control")).toBe(
      "no-store",
    );
  });

  it("serves only the pdf of a pptx version", async () => {
    const { version } = await upload("a.pptx", pptx);
    const res = get(version.id, ["deck.pdf"]);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("content-security-policy")).toBe(SANDBOX);
    expect(await res.text()).toBe(PDF);
    expect(get(version.id, ["index.html"]).status).toBe(404);
    expect(get(version.id, ["..", "original.pptx"]).status).toBe(404);
    expect(get(version.id, ["render", "deck.pdf"]).status).toBe(404);
  });

  it("serves only the numbered slides of a photos version", async () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const zip = makeZip([{ name: "a.png", data: png }]);
    const { version } = await upload("pics.zip", zip);
    const res = get(version.id, ["slides", "0001.png"]);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("content-security-policy")).toBe(SANDBOX);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(Buffer.from(await res.arrayBuffer())).toEqual(png);
    expect(get(version.id, ["index.html"]).status).toBe(404);
    expect(get(version.id, ["original.zip"]).status).toBe(404);
    expect(get(version.id, ["slides", "..", "original.zip"]).status).toBe(404);
    expect(get(version.id, ["slides", "1.png"]).status).toBe(404);
  });

  it("serves the pdf of a restored pptx version", async () => {
    const { deck } = await upload("a.pptx", pptx);
    await upload("a.pptx", pptx, deck.id);
    const restored = restoreVersion(db, deck.id, 1, "owner");
    expect(get(restored.id, ["deck.pdf"]).status).toBe(200);
  });

  it("serves a restored version from the source folder", async () => {
    const { deck } = await upload("a.html", Buffer.from("<p>first</p>"));
    await upload("a.html", Buffer.from("<p>second</p>"), deck.id);
    const restored = restoreVersion(db, deck.id, 1, "owner");
    expect(await get(restored.id, ["index.html"]).text()).toContain("first");
  });

  it("stops serving a deleted deck", async () => {
    const { deck, version } = await upload("a.html", Buffer.from("<p>x</p>"));
    deleteDeck(db, deck.id);
    expect(get(version.id, ["index.html"]).status).toBe(404);
  });
});
