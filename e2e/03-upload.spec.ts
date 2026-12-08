import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type APIRequestContext, expect, test } from "@playwright/test";
import { makeZip } from "../src/lib/upload/test-zip";
import { ADMIN, openAs } from "./helpers";

test.describe.configure({ mode: "serial" });

type Upload = { name: string; mimeType: string; buffer: Buffer };

const htmlFile = (name: string, size?: number): Upload => ({
  name,
  mimeType: "text/html",
  buffer: size ? Buffer.alloc(size, "a") : Buffer.from(`<h1>${name}</h1>`),
});

const zipFile = (name: string, entries: Parameters<typeof makeZip>[0]) => ({
  name,
  mimeType: "application/zip",
  buffer: makeZip(entries),
});

let api: APIRequestContext;
let deckId: string;

function post(path: string, file: Upload) {
  return api.post(path, { multipart: { file } });
}

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage();
  await openAs(page, ADMIN);
  api = page.request;
});

test("a new html deck gets its title from the file name", async () => {
  const res = await post("/api/decks", htmlFile("KVE pitch.html"));
  expect(res.status()).toBe(201);
  const body = await res.json();
  expect(body).toMatchObject({ title: "KVE pitch", version: 1 });
  deckId = body.deckId;
});

test("a zip becomes version 2 of an html deck", async () => {
  const res = await post(
    `/api/decks/${deckId}/versions`,
    zipFile("kve.zip", [
      { name: "kve/index.html", data: "<h1>v2</h1>" },
      { name: "kve/a.css", data: "body{}" },
    ]),
  );
  expect(res.status()).toBe(201);
  expect((await res.json()).version).toBe(2);
});

test("a pptx cannot be a version of an html deck", async () => {
  const res = await post(`/api/decks/${deckId}/versions`, {
    name: "x.pptx",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("pptx"),
  });
  expect(res.status()).toBe(400);
  expect((await res.json()).error).toBe("wrong_kind");
});

test("a broken pptx shows why it was refused", async ({ browser }) => {
  const page = await browser.newPage();
  await openAs(page, ADMIN);
  await page.getByLabel("Choose a deck file").setInputFiles({
    name: "Broken.pptx",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("not a pptx"),
  });
  await expect(page.getByRole("status")).toHaveText(
    "This PowerPoint could not be turned into slides. Check that it opens in PowerPoint, or download and re-save it.",
  );
  await page.close();
});

test("a locked pdf shows why it was refused", async ({ browser }) => {
  const page = await browser.newPage();
  await openAs(page, ADMIN);
  await page.getByLabel("Choose a deck file").setInputFiles({
    name: "Locked.pdf",
    mimeType: "application/pdf",
    buffer: readFileSync(join(process.cwd(), "e2e/fixtures/locked.pdf")),
  });
  await expect(page.getByRole("status")).toHaveText(
    "This PDF has a password. Remove the password, then upload it again.",
  );
  await page.close();
});

test("an old .ppt is refused with its own message", async () => {
  const res = await post("/api/decks", {
    name: "old.ppt",
    mimeType: "application/vnd.ms-powerpoint",
    buffer: Buffer.from("ppt"),
  });
  expect(res.status()).toBe(415);
  expect((await res.json()).error).toBe("ppt_old");
});

test("a 20 MB file arrives whole", async () => {
  const res = await post("/api/decks", htmlFile("big.html", 20_971_520));
  expect(res.status()).toBe(201);
  expect((await res.json()).sizeBytes).toBe(20_971_520);
});

test("a file over 25 MB is refused", async () => {
  const res = await post("/api/decks", htmlFile("huge.html", 26_214_401));
  expect(res.status()).toBe(413);
  expect((await res.json()).error).toBe("too_large");
});

test("other file types are refused", async () => {
  const res = await post("/api/decks", {
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("notes"),
  });
  expect(res.status()).toBe(415);
  expect((await res.json()).error).toBe("unsupported_type");
});

test("unsafe and index-less zips are refused", async () => {
  const unsafe = await post(
    "/api/decks",
    zipFile("evil.zip", [
      { name: "index.html", data: "x" },
      { name: "../evil.html", data: "x" },
    ]),
  );
  expect(unsafe.status()).toBe(400);
  expect((await unsafe.json()).error).toBe("zip_unsafe");

  const deep = await post(
    "/api/decks",
    zipFile("deep.zip", [{ name: "a/b/index.html", data: "x" }]),
  );
  expect(deep.status()).toBe(400);
  expect((await deep.json()).error).toBe("zip_no_index");
});

test("a version for an unknown deck is 404", async () => {
  const res = await post(
    `/api/decks/${crypto.randomUUID()}/versions`,
    htmlFile("x.html"),
  );
  expect(res.status()).toBe(404);
  expect((await res.json()).error).toBe("not_found");
});

test("an upload without a session is 401", async ({ playwright, baseURL }) => {
  const anonymous = await playwright.request.newContext({ baseURL });
  const res = await anonymous.post("/api/decks", {
    multipart: { file: htmlFile("x.html") },
  });
  expect(res.status()).toBe(401);
  await anonymous.dispose();
});
