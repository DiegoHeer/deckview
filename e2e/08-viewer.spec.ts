import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from "@playwright/test";
import { makeZip } from "../src/lib/upload/test-zip";
import { ADMIN, openAs } from "./helpers";
import { buildPptx } from "./pptx-fixture";

test.describe.configure({ mode: "serial" });

const SANDBOX = "allow-scripts allow-popups allow-forms";

// Three slides on hashes #1–#3, a click counter, and a probe that tries to
// reach the app from inside the sandbox.
const DECK = `<!doctype html><html><head><title>Probe deck</title></head><body>
<h1>Probe deck</h1><p id="probe"></p><p id="clicks">0</p><p id="hint">deck keys</p>
<script>
  let n = 1;
  addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight" && n < 3) location.hash = "#" + ++n;
    if (e.key === "ArrowLeft" && n > 1) location.hash = "#" + --n;
  });
  let clicks = 0;
  addEventListener("click", () => { document.getElementById("clicks").textContent = String(++clicks); });
  const out = [];
  try { document.cookie; out.push("cookie-open"); } catch { out.push("cookie-blocked"); }
  try { parent.document; out.push("parent-open"); } catch { out.push("parent-blocked"); }
  fetch("/api/decks", { credentials: "include" })
    .then(() => out.push("api-open"), () => out.push("api-blocked"))
    .finally(() => { document.getElementById("probe").textContent = out.join(" "); });
</script></body></html>`;

let api: APIRequestContext;
let page: Page;
let deckId: string;
let pptxId: string;

async function upload(
  name: string,
  buffer: Buffer,
  mimeType: string,
  id?: string,
) {
  const path = id ? `/api/decks/${id}/versions` : "/api/decks";
  const res = await api.post(path, {
    multipart: { file: { name, mimeType, buffer } },
  });
  expect(res.ok()).toBe(true);
  return (await res.json()).deckId as string;
}

const stage = () => page.locator(".stage");
const counter = () => page.locator(".vcount");
const deck = () => page.frameLocator(".stage iframe");

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await openAs(page, ADMIN);
  api = page.request;
  deckId = await upload("Probe deck.html", Buffer.from(DECK), "text/html");
});

test("the cover stays until a slow deck has loaded", async () => {
  // Away from the workspace: its thumbnail maker loads decks too and would take the slow request.
  await page.goto("about:blank");
  await page.route(
    "**/d/**",
    async (route) => {
      await new Promise((done) => setTimeout(done, 1500));
      await route.continue();
    },
    { times: 1 },
  );
  await page.goto(`/decks/${deckId}`);
  await page.waitForTimeout(500);
  await expect(page.locator(".loadscr")).toBeVisible({ timeout: 100 });
  await expect(page.locator(".loadscr")).toBeHidden();
});

test("a card opens the deck in a sandboxed frame", async () => {
  await page.goto("/");
  await page.getByRole("link", { name: "Probe deck" }).first().click();
  await page.waitForURL(`**/decks/${deckId}`);
  await expect(page.locator(".stage iframe")).toHaveAttribute(
    "sandbox",
    SANDBOX,
  );
  await expect(deck().locator("#probe")).toHaveText(
    "cookie-blocked parent-blocked api-blocked",
  );
});

test("keys and buttons move through the slides", async () => {
  await page.locator("body").press("ArrowRight");
  await expect(stage()).toHaveAttribute("data-slide-key", "#2");
  await page.getByRole("button", { name: "Next slide" }).click();
  await expect(stage()).toHaveAttribute("data-slide-key", "#3");
  await page.getByRole("button", { name: "Previous slide" }).click();
  await expect(stage()).toHaveAttribute("data-slide-key", "#2");
});

test("arrow keys in the version menu stay in the menu", async () => {
  await page.getByRole("button", { name: "v1, switch version" }).click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("PageDown");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  // From #2 one step back is #1; a key that leaked to the deck would give #2.
  await page.locator("body").press("ArrowLeft");
  await expect(stage()).toHaveAttribute("data-slide-key", "#1");
  await page.locator("body").press("ArrowRight");
  await expect(stage()).toHaveAttribute("data-slide-key", "#2");
});

test("a click in the deck closes the version menu", async () => {
  await page.getByRole("button", { name: "v1, switch version" }).click();
  await expect(page.getByRole("menu")).toBeVisible();
  await deck().locator("h1").click();
  await expect(page.getByRole("menu")).toHaveCount(0);
});

test("deck files carry the sandbox header and the nav script", async () => {
  const src = await page.locator(".stage iframe").getAttribute("src");
  expect(src).toMatch(/^\/d\/[^/]+\/index\.html$/);
  const res = await api.get(src ?? "");
  expect(res.headers()["content-security-policy"]).toBe(`sandbox ${SANDBOX}`);
  expect(await res.text()).toContain("__dv/nav.js");
});

test("a deck's own key hint is hidden", async () => {
  await expect(deck().locator("h1")).toBeVisible();
  await expect(deck().locator("#hint")).toBeHidden();
});

test("the keys show under the deck, then fade", async () => {
  await page.reload();
  const keys = page.locator(".vkeys");
  await expect(keys).toHaveText("←→moveFfull screenRremoteCcomments");
  await expect(keys).toHaveCSS("opacity", "1");
  await expect(keys).toHaveCSS("opacity", "0", { timeout: 10_000 });
});

test("F toggles full screen and Escape leaves it", async () => {
  await page.locator("body").press("f");
  await expect(page.locator(".vroot")).toHaveClass(/\bfs\b/);
  await expect(page.locator(".vkeys")).toBeHidden();
  await page.locator("body").press("Escape");
  await expect(page.locator(".vroot")).not.toHaveClass(/\bfs\b/);
});

test("an old version can be viewed and made current", async () => {
  await upload(
    "Probe deck.html",
    Buffer.from(DECK.replace("Probe deck</h1>", "v2</h1>")),
    "text/html",
    deckId,
  );
  await page.goto(`/decks/${deckId}`);
  const chip = page.getByRole("button", { name: "v2, switch version" });
  await chip.click();
  await page.getByRole("menuitem", { name: /^v1/ }).click();
  await page.waitForURL(`**/decks/${deckId}?v=1`);
  const notice = page.getByText("Older version (v1). Links show v2.");
  await expect(notice).toBeVisible();

  await page.locator("body").press("f");
  await expect(page.locator(".vroot")).toHaveClass(/\bfs\b/);
  await expect(notice).toBeHidden();
  await page.locator("body").press("Escape");
  await expect(page.locator(".vroot")).not.toHaveClass(/\bfs\b/);
  await expect(notice).toBeVisible();

  await page.getByRole("button", { name: "Make current" }).click();
  await expect(page.getByText("v1 restored as v3")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "v3, switch version" }),
  ).toBeVisible();
  await expect(page.getByText(/Older version/)).toHaveCount(0);
});

test("relative assets in a zip deck load", async () => {
  const zip = makeZip([
    {
      name: "site/index.html",
      data: '<link rel="stylesheet" href="css/style.css"><h1>Styled</h1>',
    },
    { name: "site/css/style.css", data: "h1 { color: rgb(1, 2, 3); }" },
  ]);
  const id = await upload("Styled.zip", zip, "application/zip");
  await page.goto(`/decks/${id}`);
  await expect(deck().locator("h1")).toHaveCSS("color", "rgb(1, 2, 3)");
});

test("a pptx deck shows its slides", async () => {
  pptxId = await upload(
    "Slides.pptx",
    buildPptx(["One", "Two", "Three"]),
    "application/octet-stream",
  );
  await page.goto(`/decks/${pptxId}`);
  await expect(page.locator(".stage canvas")).toBeVisible();
  await expect(counter()).toHaveText("1 / 3");
  await expect(counter()).toHaveAttribute("aria-live", "polite");
  await expect(page.locator(".vkeys")).toHaveText(
    "←→moveFfull screenRremoteCcomments",
  );
  await expect(
    page.getByRole("button", { name: "Previous slide" }),
  ).toBeDisabled();
  await page.locator("body").press("ArrowRight");
  await expect(counter()).toHaveText("2 / 3");
  await page.getByRole("button", { name: "Next slide" }).click();
  await expect(counter()).toHaveText("3 / 3");
  await page.locator("body").press("ArrowRight");
  await expect(counter()).toHaveText("3 / 3");
  const next = page.getByRole("button", { name: "Next slide" });
  await expect(next).toBeDisabled();
  await expect(next).toBeFocused();
  await expect(page.getByRole("img", { name: /slide 3 of 3/ })).toBeVisible();
});

test("first and last slide buttons and Home/End jump to the ends", async () => {
  const first = page.getByRole("button", {
    name: "First slide",
    includeHidden: true,
  });
  const last = page.getByRole("button", {
    name: "Last slide",
    includeHidden: true,
  });
  await expect(counter()).toHaveText("3 / 3");
  await expect(last).toHaveClass(/gone/);
  await first.click();
  await expect(counter()).toHaveText("1 / 3");
  await expect(first).toHaveClass(/gone/);
  await expect(last).not.toHaveClass(/gone/);
  await page.locator("body").press("End");
  await expect(counter()).toHaveText("3 / 3");
  await page.locator("body").press("Home");
  await expect(counter()).toHaveText("1 / 3");
});

test("the pdf of a pptx deck carries the sandbox header", async () => {
  const pdf = await stage().getAttribute("data-pdf");
  expect(pdf).toMatch(/\/deck\.pdf$/);
  const res = await page.request.get(pdf ?? "");
  expect(res.headers()["content-type"]).toBe("application/pdf");
  expect(res.headers()["content-security-policy"]).toContain("sandbox");
});

test("a restored pptx version shows its slides", async () => {
  await upload(
    "Slides.pptx",
    buildPptx(["Again"]),
    "application/octet-stream",
    pptxId,
  );
  await page.goto(`/decks/${pptxId}`);
  await expect(counter()).toHaveText("1 / 1");
  await page.goto(`/decks/${pptxId}?v=1`);
  await page.getByRole("button", { name: "Make current" }).click();
  await expect(
    page.getByRole("button", { name: "v3, switch version" }),
  ).toBeVisible();
  await expect(counter()).toHaveText("1 / 3");
});

test("an unknown deck is not found", async () => {
  const res = await page.goto("/decks/no-such-deck");
  expect(res?.status()).toBe(404);
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("a tap on the right edge moves one slide and sends no click", async ({
    page: phone,
  }) => {
    await openAs(phone, ADMIN, `/decks/${deckId}`);
    const frame = phone.frameLocator(".stage iframe");
    await expect(frame.locator("#probe")).not.toHaveText("");
    // The probe can be filled before the frame's load event lifts the cover.
    await expect(phone.locator(".loadscr")).toBeHidden();
    const box = await phone.locator(".stage").boundingBox();
    if (!box) throw new Error("no stage");
    await phone.touchscreen.tap(
      box.x + box.width * 0.9,
      box.y + box.height / 2,
    );
    await expect(phone.locator(".stage")).toHaveAttribute(
      "data-slide-key",
      "#2",
    );
    await expect(frame.locator("#clicks")).toHaveText("0");
  });

  test("a tap on the right edge of a pptx slide moves one slide", async ({
    page: phone,
  }) => {
    await openAs(phone, ADMIN, `/decks/${pptxId}`);
    const canvas = phone.locator(".stage canvas");
    await expect(phone.locator(".vcount")).toHaveText("1 / 3");
    const box = await canvas.boundingBox();
    if (!box) throw new Error("no canvas");
    await phone.touchscreen.tap(
      box.x + box.width * 0.9,
      box.y + box.height / 2,
    );
    await expect(phone.locator(".vcount")).toHaveText("2 / 3");
  });
});
