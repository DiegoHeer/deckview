import { expect, type Page, test } from "@playwright/test";
import { ADMIN, signIn } from "./helpers";

test.describe.configure({ mode: "serial" });

let page: Page;
let deckId: string;

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await signIn(page, ADMIN);
  const res = await page.request.post("/api/decks", {
    multipart: {
      file: {
        name: "Polish deck.html",
        mimeType: "text/html",
        buffer: Buffer.from("<!doctype html><h1>Polish deck</h1>"),
      },
    },
  });
  expect(res.ok()).toBe(true);
  deckId = (await res.json()).deckId;
});

test("tooltips show on hover and focus, with the key", async () => {
  await page.goto(`/decks/${deckId}`);
  const tip = page.getByRole("tooltip");
  await page.getByRole("button", { name: "Full screen" }).hover();
  await expect(tip).toBeVisible();
  await expect(tip).toContainText(
    "Full screen. Controls hide when you stop moving",
  );
  await expect(tip.locator("kbd")).toHaveText("F");
  const box = await tip.boundingBox();
  const view = page.viewportSize();
  expect(box && view).toBeTruthy();
  if (box && view) {
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(view.width);
    expect(box.y + box.height).toBeLessThanOrEqual(view.height);
  }

  await page.goto("/");
  await page.getByRole("searchbox", { name: "Search decks" }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Upload deck" })).toBeFocused();
  await expect(tip).toBeVisible({ timeout: 200 });
  await expect(tip).toContainText("Add a deck");
});

test("a tooltip shows in a dialog and goes when the dialog closes", async () => {
  await page.goto(`/decks/${deckId}`);
  await page.getByRole("button", { name: "Share" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("tab", { name: "Team" }).click();
  await expect(dialog.getByText("Owner", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).hover();
  const tip = page.getByRole("tooltip");
  await expect(tip).toBeVisible();
  await expect(tip.locator("kbd")).toHaveText("Esc");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(tip).toBeHidden();
});

test("tabs and menus work by keyboard", async () => {
  await page.goto("/");
  const mine = page.getByRole("tab", { name: /Private and shared by me/ });
  const shared = page.getByRole("tab", { name: /Shared with me/ });
  await mine.click();
  await page.keyboard.press("ArrowRight");
  await expect(shared).toBeFocused();
  await expect(shared).toHaveAttribute("aria-selected", "true");
  await expect(mine).toHaveAttribute("tabindex", "-1");
  await expect(
    page.getByRole("tabpanel", { name: /Shared with me/ }),
  ).toBeVisible();
  await page.keyboard.press("Home");
  await expect(mine).toHaveAttribute("aria-selected", "true");

  await page.getByRole("button", { name: "Account" }).focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("menu");
  const settings = menu.getByRole("menuitem", { name: "Settings" });
  const signOut = menu.getByRole("menuitem", { name: "Sign out" });
  const system = menu.getByRole("menuitemradio", { name: "System" });
  await expect(system).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(
    menu.getByRole("menuitemradio", { name: "Light" }),
  ).toBeFocused();
  await page.keyboard.press("End");
  await expect(signOut).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(settings).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(system).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(signOut).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(menu).toHaveCount(0);
});

test("pages have one main heading and a main landmark", async ({ browser }) => {
  await page.goto("/settings/users");
  await expect(
    page.getByRole("heading", { level: 1, name: "Users" }),
  ).toBeVisible();
  await page.goto(`/decks/${deckId}`);
  await expect(page.getByRole("main")).toBeVisible();

  const guest = await (await browser.newContext()).newPage();
  await guest.goto("/sign-in");
  await expect(
    guest.getByRole("heading", { level: 1, name: "Sign in to DeckView" }),
  ).toBeVisible();
  await guest.context().close();
});

test("an unknown page shows the not-found page", async () => {
  const res = await page.goto(`/decks/nope`);
  expect(res?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { level: 1, name: "Page not found" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Back to your workspace" }).click();
  await page.waitForURL((url) => url.pathname === "/");
});

test("an empty workspace offers Upload deck", async ({ browser }) => {
  const email = "empty-polish@example.com";
  await page.goto("/settings/users");
  await page.getByLabel("Email to invite").fill(email);
  await page.getByRole("button", { name: "Invite", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText(
    `Invited ${email}. Send them the sign-in link.`,
  );

  const fresh = await (await browser.newContext()).newPage();
  await signIn(fresh, email);
  await expect(fresh.getByText("Nothing here yet")).toBeVisible();
  const chooser = fresh.waitForEvent("filechooser");
  await fresh
    .getByRole("tabpanel")
    .getByRole("button", { name: "Upload deck" })
    .click();
  await chooser;
  await fresh.context().close();
});

test.describe("on a 360 px phone", () => {
  test.use({ viewport: { width: 360, height: 740 } });
  const LONG = "a-very-long-mailbox-name-for-tests@example.com";

  const noSideScroll = (p: Page) =>
    p.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    );

  test("pages and the share dialog fit the width", async ({ page: phone }) => {
    await signIn(phone, ADMIN, "/sign-in?next=%2Fsettings%2Fusers");
    await phone.getByLabel("Email to invite").fill(LONG);
    await phone.getByRole("button", { name: "Invite", exact: true }).click();
    await expect(phone.getByRole("status")).toHaveText(
      `Invited ${LONG}. Send them the sign-in link.`,
    );
    expect(await noSideScroll(phone)).toBe(true);

    await phone.goto(`/decks/${deckId}`);
    await expect(phone.getByRole("button", { name: "Share" })).toBeVisible();
    await phone.getByRole("button", { name: "Share" }).click();
    await phone.getByRole("tab", { name: "Team" }).click();
    await phone.getByLabel("Add teammate").fill(`x${LONG}`);
    await expect(
      phone.getByRole("button", { name: /^Invite .* and share$/ }),
    ).toBeVisible();
    expect(await noSideScroll(phone)).toBe(true);
    const dialog = await phone.getByRole("dialog").boundingBox();
    expect(dialog && dialog.x + dialog.width <= 360).toBe(true);
  });
});

test("the app has a manifest, page titles and a preview image", async () => {
  const manifest = await page.request.get("/manifest.webmanifest");
  expect(manifest.ok()).toBe(true);
  expect((await manifest.json()).name).toBe("DeckView");

  await page.goto(`/decks/${deckId}`);
  await expect(page).toHaveTitle("Polish deck · DeckView");
  await page.goto("/");
  await expect(page).toHaveTitle("Decks · DeckView");

  const og = await page
    .locator('meta[property="og:image"]')
    .getAttribute("content");
  expect(og?.startsWith(new URL(page.url()).origin)).toBe(true);

  const image = await page.request.get("/opengraph-image");
  expect(image.headers()["content-type"]).toBe("image/png");
});

test("no element keeps a native title tooltip", async () => {
  await page.goto(`/decks/${deckId}`);
  await expect(
    page.locator("button[title], a[title], [role=button][title]"),
  ).toHaveCount(0);
});
