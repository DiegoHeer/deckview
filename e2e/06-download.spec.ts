import {
  type APIRequestContext,
  expect,
  request,
  test,
} from "@playwright/test";
import { ADMIN, signIn } from "./helpers";

test.describe.configure({ mode: "serial" });

const deck = Buffer.from("<h1>Download me</h1>");
let api: APIRequestContext;
let deckId: string;

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage();
  await signIn(page, ADMIN);
  api = page.request;
  const res = await api.post("/api/decks", {
    multipart: {
      file: { name: "Download me.html", mimeType: "text/html", buffer: deck },
    },
  });
  deckId = (await res.json()).deckId;
});

test("a version downloads as the original file", async () => {
  const res = await api.get(`/api/decks/${deckId}/versions/1/download`);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-disposition"]).toMatch(
    /^attachment; filename="Download me.html"/,
  );
  expect(await res.body()).toEqual(deck);
});

test("an unknown version is not found", async () => {
  const res = await api.get(`/api/decks/${deckId}/versions/9/download`);
  expect(res.status()).toBe(404);
});

test("a download needs a session", async ({ baseURL }) => {
  const anonymous = await request.newContext({ baseURL });
  const res = await anonymous.get(`/api/decks/${deckId}/versions/1/download`);
  expect(res.status()).toBe(401);
  await anonymous.dispose();
});
