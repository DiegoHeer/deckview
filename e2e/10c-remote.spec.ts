import { type Browser, expect, type Page, test } from "@playwright/test";
import { ADMIN, signIn } from "./helpers";

// Runs before 11-public-viewer: its last test blocks /s/ for this address.
test.describe.configure({ mode: "serial" });

const TITLE = "Remote pitch";
const NAME = "remote-e2e";
const OUTSIDER = "b@example.com";

// A three-slide deck with a tiny Reveal stand-in, so the viewer knows the count.
const DECK = `<h1 id="t">Slide 1</h1><script>
  let i = 0;
  const show = () => {
    document.getElementById("t").textContent = "Slide " + (i + 1);
    location.hash = "#/" + i;
  };
  window.Reveal = {
    next() { if (i < 2) { i++; show(); } },
    prev() { if (i > 0) { i--; show(); } },
    getTotalSlides: () => 3,
    getSlidePastCount: () => i,
    on() {},
  };
</script>`;

let owner: Page;
let phone: Page;
let screen: Page;
let pairPath: string;

async function signedInPage(browser: Browser, email: string) {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, email);
  return page;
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

async function pair() {
  await screen.getByRole("button", { name: "Remote", exact: true }).click();
  const dialog = screen.getByRole("dialog", { name: "Scan with your phone" });
  await expect(dialog).toBeVisible();
  const url = await dialog.getByText("/remote/").textContent();
  pairPath = new URL(url ?? "").pathname;
  await phone.goto(pairPath);
  await expect(phone.getByRole("button", { name: "Next" })).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(screen.getByRole("button", { name: "Remote on" })).toBeVisible();
}

const count = (page: Page) => page.getByText(/^\d+ \/ 3$/).first();

test.beforeAll(async ({ browser }) => {
  owner = await signedInPage(browser, ADMIN);
  phone = await owner.context().newPage();
  screen = await (await browser.newContext()).newPage();

  const upload = await owner.request.post("/api/decks", {
    multipart: {
      file: {
        name: `${TITLE}.html`,
        mimeType: "text/html",
        buffer: Buffer.from(DECK),
      },
    },
  });
  expect(upload.ok()).toBe(true);

  const dialog = await openLinkTab();
  await dialog.getByRole("button", { name: "Create public link" }).click();
  await dialog.getByLabel("Link name").fill(NAME);
  await expect(dialog.getByText("Available")).toBeVisible();
  await dialog.getByRole("button", { name: "Save name" }).click();
  const gate = dialog.getByRole("switch", { name: /Ask for email/ });
  await gate.click();
  await expect(gate).toHaveAttribute("aria-checked", "true");

  await screen.goto(`/s/${NAME}`);
  await screen.getByLabel("Your email").fill("guest@customer.com");
  await screen.getByRole("button", { name: "View deck" }).click();
  await expect(screen.locator(".vcount")).toHaveText("1 / 3");
});

test("the public screen pairs a signed-in phone", async () => {
  await pair();
  await expect(count(phone)).toHaveText("1 / 3");
});

test("next on the phone moves the screen", async () => {
  await phone.getByRole("button", { name: "Next" }).click();
  await expect(screen.locator(".vcount")).toHaveText("2 / 3");
  await expect(count(phone)).toHaveText("2 / 3");
});

test("a reload of the phone keeps the remote", async () => {
  await phone.reload();
  await phone.getByRole("button", { name: "Next" }).click();
  await expect(screen.locator(".vcount")).toHaveText("3 / 3");
  await phone.getByRole("button", { name: "Back" }).click();
  await expect(screen.locator(".vcount")).toHaveText("2 / 3");
});

test("a visitor cannot use the code", async ({ browser }) => {
  const outsider = await signedInPage(browser, OUTSIDER);
  await outsider.goto(pairPath);
  await expect(
    outsider.getByText("This code is used or has expired"),
  ).toBeVisible();
  await outsider.context().close();
});

test("ending on the screen ends the phone", async () => {
  await screen.getByRole("button", { name: "Remote on" }).click();
  await screen.getByRole("menuitem", { name: "End remote" }).click();
  await expect(phone.getByText("Remote ended")).toBeVisible();
  await expect(
    screen.getByRole("button", { name: "Remote", exact: true }),
  ).toBeVisible();
});

test("a screen reload ends the phone", async () => {
  await pair();
  await screen.reload();
  await expect(phone.getByText("Remote ended")).toBeVisible({
    // 15 s grace after the stream closes, plus time to notice the close.
    timeout: 40_000,
  });
});
