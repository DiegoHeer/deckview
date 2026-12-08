import { type Browser, expect, type Page, test } from "@playwright/test";
import { ADMIN, signIn } from "./helpers";

test.describe.configure({ mode: "serial" });

const TITLE = "Pitch public";

let owner: Page;
let visitor: Page;
let deckId: string;
let name = "pitch-e2e";

async function signedInPage(browser: Browser, email: string) {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, email);
  return page;
}

function htmlFile(text: string) {
  return {
    name: `${TITLE}.html`,
    mimeType: "text/html",
    buffer: Buffer.from(`<h1>${text}</h1>`),
  };
}

async function openLinkTab() {
  await owner.goto("/");
  await owner
    .getByRole("article", { name: TITLE, exact: true })
    .getByRole("button", { name: "Share" })
    .click();
  const dialog = owner.getByRole("dialog", { name: `Share “${TITLE}”` });
  await dialog.getByRole("tab", { name: "Public link" }).click();
  return dialog;
}

async function setOption(label: RegExp) {
  const dialog = await openLinkTab();
  const option = dialog.getByRole("switch", { name: label });
  await option.click();
  await expect(option).toHaveAttribute("aria-checked", "true");
}

const visit = (path = "") => visitor.goto(`/s/${name}${path}`);

test.beforeAll(async ({ browser }) => {
  owner = await signedInPage(browser, ADMIN);
  visitor = await (await browser.newContext()).newPage();

  const first = await owner.request.post("/api/decks", {
    multipart: { file: htmlFile("v1") },
  });
  expect(first.ok()).toBe(true);
  deckId = (await first.json()).deckId;
  const second = await owner.request.post(`/api/decks/${deckId}/versions`, {
    multipart: { file: htmlFile("v2") },
  });
  expect(second.ok()).toBe(true);

  const dialog = await openLinkTab();
  await dialog.getByRole("button", { name: "Create public link" }).click();
  await dialog.getByLabel("Link name").fill(name);
  await expect(dialog.getByText("Available")).toBeVisible();
  await dialog.getByRole("button", { name: "Save name" }).click();
  await expect(dialog.getByLabel("Link address")).toHaveValue(
    new RegExp(`/s/${name}$`),
  );
  await expect(
    dialog.getByRole("link", { name: "Open as a viewer" }),
  ).toHaveAttribute("href", new RegExp(`/s/${name}$`));
});

test("a visitor opens the newest version", async () => {
  await visit();
  await expect(visitor.getByText(TITLE, { exact: true })).toBeVisible();
  await expect(visitor.getByText("Shared by ")).toBeVisible();
  await expect(
    visitor.getByRole("link", { name: "Back to workspace" }),
  ).toHaveCount(0);
  await expect(
    visitor.getByRole("button", { name: "v2, switch version" }),
  ).toHaveCount(0);
  await expect(visitor.getByRole("link", { name: "Download" })).toHaveCount(0);
  await expect(
    visitor.frameLocator("iframe").getByRole("heading", { name: "v2" }),
  ).toBeVisible();
});

test("older versions only when allowed", async () => {
  await visit("?v=1");
  await expect(
    visitor.frameLocator("iframe").getByRole("heading", { name: "v2" }),
  ).toBeVisible();

  await setOption(/Allow older versions/);
  await visit("?v=1");
  await expect(
    visitor.frameLocator("iframe").getByRole("heading", { name: "v1" }),
  ).toBeVisible();
  await expect(
    visitor.getByRole("button", { name: "Back to v2" }),
  ).toBeVisible();
});

test("download only when allowed", async () => {
  const before = await visitor.request.get(`/s/${name}/download?v=2`);
  expect(before.status()).toBe(404);

  await setOption(/Allow download/);
  const after = await visitor.request.get(`/s/${name}/download?v=2`);
  expect(after.status()).toBe(200);
  expect(after.headers()["content-disposition"]).toMatch(/^attachment/);
  await visit();
  await expect(visitor.getByRole("link", { name: "Download" })).toBeVisible();
});

test("the email gate", async () => {
  await setOption(/Ask for email/);
  await visit();
  await expect(visitor.getByText("Enter your email to view.")).toBeVisible();
  const email = visitor.getByLabel("Your email");
  await email.fill("nope");
  await visitor.getByRole("button", { name: "View deck" }).click();
  await expect(
    visitor.getByText("Enter a full email address."),
  ).toHaveAttribute("role", "alert");

  await email.fill("guest@customer.com");
  await visitor.getByRole("button", { name: "View deck" }).click();
  await expect(
    visitor.frameLocator("iframe").getByRole("heading", { name: "v2" }),
  ).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByLabel("Your email")).toHaveCount(0);
  await expect(
    visitor.frameLocator("iframe").getByRole("heading", { name: "v2" }),
  ).toBeVisible();
});

test("the gate turned off while the form is open", async ({ browser }) => {
  const late = await (await browser.newContext()).newPage();
  await late.goto(`/s/${name}`);
  await expect(late.getByLabel("Your email")).toBeVisible();

  const dialog = await openLinkTab();
  const gate = dialog.getByRole("switch", { name: /Ask for email/ });
  await gate.click();
  await expect(gate).toHaveAttribute("aria-checked", "false");

  await late.getByLabel("Your email").fill("late@customer.com");
  await late.getByRole("button", { name: "View deck" }).click();
  await expect(
    late.frameLocator("iframe").getByRole("heading", { name: "v2" }),
  ).toBeVisible();

  await gate.click();
  await expect(gate).toHaveAttribute("aria-checked", "true");
  await late.context().close();
});

test("a renamed link stops at once", async () => {
  const dialog = await openLinkTab();
  await dialog.getByLabel("Link name").fill(`${name}-2`);
  await expect(dialog.getByText("Available")).toBeVisible();
  await dialog.getByRole("button", { name: "Save name" }).click();
  await expect(owner.getByRole("status")).toHaveText(
    "Link renamed. The old link no longer works.",
  );

  const old = await visitor.request.get(`/s/${name}`);
  expect(old.status()).toBe(404);
  name = `${name}-2`;
  await visit();
  await expect(visitor.getByText("Enter your email to view.")).toBeVisible();
});

test("a revoked link is not active", async () => {
  const dialog = await openLinkTab();
  await dialog.getByRole("button", { name: "Revoke link" }).click();
  await expect(owner.getByRole("status")).toHaveText(
    "Link revoked. It no longer works.",
  );
  await visit();
  await expect(visitor.getByText("This link is not active")).toBeVisible();
  const download = await visitor.request.get(`/s/${name}/download?v=2`);
  expect(download.status()).toBe(404);
});

test("a link to a deleted deck is not active", async () => {
  const title = "Gone public";
  const res = await owner.request.post("/api/decks", {
    multipart: {
      file: {
        name: `${title}.html`,
        mimeType: "text/html",
        buffer: Buffer.from("<h1>gone</h1>"),
      },
    },
  });
  expect(res.ok()).toBe(true);

  await owner.goto("/");
  const goneCard = owner.getByRole("article", { name: title, exact: true });
  await goneCard.getByRole("button", { name: "Share" }).click();
  const dialog = owner.getByRole("dialog", { name: `Share “${title}”` });
  await dialog.getByRole("tab", { name: "Public link" }).click();
  await dialog.getByRole("button", { name: "Create public link" }).click();
  const address = await dialog.getByLabel("Link address").inputValue();
  await dialog.getByRole("button", { name: "Done" }).click();

  owner.once("dialog", (confirm) => confirm.accept());
  await goneCard.getByRole("button", { name: "More" }).click();
  await owner.getByRole("menuitem", { name: "Delete" }).click();
  await expect(owner.getByRole("status")).toHaveText(`“${title}” deleted`);

  await visitor.goto(new URL(address).pathname);
  await expect(visitor.getByText("This link is not active")).toBeVisible();
});

test("an unknown name shows the not-found page", async () => {
  const res = await visitor.goto("/s/no-such-link");
  expect(res?.status()).toBe(404);
  await expect(
    visitor.getByRole("heading", { level: 1, name: "Page not found" }),
  ).toBeVisible();
  await expect(
    visitor.getByRole("link", { name: "Back to your workspace" }),
  ).toHaveCount(0);
});

test("the team viewer is unchanged", async () => {
  await owner.goto(`/decks/${deckId}`);
  await expect(
    owner.getByRole("link", { name: "Back to workspace" }),
  ).toBeVisible();
  await expect(owner.getByRole("button", { name: "Share" })).toBeVisible();
  await expect(owner.getByRole("link", { name: "Download" })).toBeVisible();
});

// Last test of the whole suite: it blocks /s/* for this IP for an hour.
test("unknown names are rate-limited", async () => {
  // Earlier tests already spent a miss (the renamed link), so count up to
  // the block instead of assuming a fresh IP; the unit test pins the number.
  // Every other try goes through the download route: it must count too.
  let misses = 0;
  let status = 404;
  while (status === 404 && misses < 25) {
    const path = misses % 2 ? "/download?v=1" : "";
    status = (await visitor.request.get(`/s/nope-${misses}${path}`)).status();
    if (status === 404) misses++;
  }
  expect(status).toBe(429);
  expect(misses).toBeGreaterThan(0);
  expect(misses).toBeLessThanOrEqual(21);
  const real = await visitor.request.get(`/s/${name}`);
  expect(real.status()).toBe(429);
});
