import { type Browser, expect, type Page, test } from "@playwright/test";
import { ADMIN, signIn } from "./helpers";
import { buildPptx } from "./pptx-fixture";

// Runs before 11-public-viewer: its last test blocks /s/ for this address.
test.describe.configure({ mode: "serial" });

const TITLE = "Remote pitch";
const NAME = "remote-e2e";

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
    slide(h) { i = Math.max(0, Math.min(h, 2)); show(); },
    getHorizontalSlides: () => [1, 2, 3],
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

async function pair(on = screen) {
  await on.getByRole("button", { name: "Remote", exact: true }).click();
  const dialog = on.getByRole("dialog", { name: "Scan with your phone" });
  await expect(dialog).toBeVisible();
  const url = await dialog.getByText("/remote/").textContent();
  pairPath = new URL(url ?? "").pathname;
  // A link preview only fetches the page: that must not use up the code.
  expect((await phone.request.get(pairPath)).ok()).toBe(true);
  await phone.goto(pairPath);
  await expect(phone.getByRole("button", { name: "Next" })).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(on.getByRole("button", { name: "Remote on" })).toBeVisible();
}

const count = (page: Page) => page.getByText(/^\d+ \/ 3$/).first();

test.beforeAll(async ({ browser }) => {
  owner = await signedInPage(browser, ADMIN);
  phone = await (await browser.newContext()).newPage();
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

test("the public screen pairs a phone with no sign-in", async () => {
  await pair();
  await expect(count(phone)).toHaveText("1 / 3");
  await expect(phone.getByText("Connected")).toBeVisible();
  await expect(phone.getByText("No notes on this slide")).toBeVisible();
});

test("the phone page stays dark in a light browser", async () => {
  // Playwright pages default to a light colour scheme.
  await expect(phone.locator('meta[name="color-scheme"]')).toHaveAttribute(
    "content",
    "dark",
  );
  await expect(phone.locator("body")).toHaveCSS(
    "background-color",
    "rgb(9, 9, 11)",
  );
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

async function hold(name: "Back" | "Next") {
  const box = await phone.getByRole("button", { name }).boundingBox();
  if (!box) throw new Error(`no ${name} button`);
  await phone.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await phone.mouse.down();
  await phone.waitForTimeout(1800);
  await phone.mouse.up();
}

test("holding a phone button jumps to the start or end", async () => {
  const hint = phone.getByText("Hold to jump to the start or end");
  await expect(count(phone)).toHaveText("2 / 3");
  await expect(hint).toBeVisible();
  await hold("Back");
  await expect(screen.locator(".vcount")).toHaveText("1 / 3");
  await expect(count(phone)).toHaveText("1 / 3");
  await expect(hint).toBeHidden();
  await phone.reload();
  await expect(phone.getByRole("button", { name: "Next" })).toBeVisible();
  await expect(count(phone)).toHaveText("1 / 3");
  await expect(hint).toBeHidden();
  await hold("Next");
  await expect(screen.locator(".vcount")).toHaveText("3 / 3");
  await phone.getByRole("button", { name: "Back" }).press("Enter");
  await expect(screen.locator(".vcount")).toHaveText("2 / 3");

  // The hint hides because the phone read the stored flag, not by default.
  const flag = "dv:remote-hold-hint-seen";
  expect(await phone.evaluate((k) => localStorage.getItem(k), flag)).toBe("1");
  await phone.evaluate((k) => localStorage.removeItem(k), flag);
  await phone.reload();
  await expect(hint).toBeVisible();
});

test("a second phone cannot use the code", async ({ browser }) => {
  const second = await (await browser.newContext()).newPage();
  await second.goto(pairPath);
  await expect(
    second.getByText("This code is used or has expired"),
  ).toBeVisible();
  await second.context().close();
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

// Needs office2pdf (the image has it): the pptx becomes a PDF at upload.
test("the phone shows pptx notes", async () => {
  const upload = await owner.request.post("/api/decks", {
    multipart: {
      file: {
        name: "Remote notes.pptx",
        mimeType:
          "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        buffer: buildPptx(["One", "Two", "Three"], {
          notes: ["Say hi", "", "Wrap up"],
          hidden: [1],
        }),
      },
    },
  });
  expect(upload.ok()).toBe(true);
  const { deckId } = await upload.json();

  const teamScreen = await owner.context().newPage();
  await teamScreen.goto(`/decks/${deckId}`);
  await expect(teamScreen.locator(".vcount")).toHaveText(/^1 \/ [23]$/);
  await pair(teamScreen);
  await expect(phone.getByText("Say hi")).toBeVisible();
  await expect(phone.getByText("No notes on this slide")).toHaveCount(0);

  // office2pdf may drop the hidden slide or keep it: go to the last page.
  const pages = Number(
    (await teamScreen.locator(".vcount").textContent())?.split("/ ")[1],
  );
  for (let i = 1; i < pages; i++) {
    await phone.getByRole("button", { name: "Next" }).click();
    await expect(teamScreen.locator(".vcount")).toHaveText(
      `${i + 1} / ${pages}`,
    );
  }
  await expect(phone.getByText("Wrap up")).toBeVisible();
  test.info().annotations.push({
    type: "office2pdf",
    description: `${pages} pages for 3 slides with 1 hidden`,
  });
  console.log(`office2pdf: ${pages} pages for 3 slides with 1 hidden`);
  await teamScreen.close();
});
