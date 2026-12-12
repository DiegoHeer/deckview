import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from "@playwright/test";
import { ADMIN, openAs } from "./helpers";

test.describe.configure({ mode: "serial" });

const slidesPdf = readFileSync(join(process.cwd(), "e2e/fixtures/slides.pdf"));
const htmlDeck = Buffer.from(
  "<!doctype html><html><head><title>Comment deck</title></head><body><h1>Comment deck</h1></body></html>",
);

let api: APIRequestContext;
let page: Page;

async function upload(name: string, buffer: Buffer, mimeType: string) {
  const res = await api.post("/api/decks", {
    multipart: { file: { name, mimeType, buffer } },
  });
  expect(res.ok()).toBe(true);
  return (await res.json()).deckId as string;
}

const panel = () => page.getByRole("complementary", { name: "Comments" });
const pins = () => page.locator(".pin");
const showResolved = () => page.getByRole("switch", { name: "Show resolved" });

const deckCard = (id: string) =>
  page.locator("article", { has: page.locator(`a[href="/decks/${id}"]`) });
const openCommentsBadge = (id: string) =>
  deckCard(id).getByRole("img", { name: /open comments?$/ });

async function openPanel() {
  await page.locator("body").press("c");
  await expect(panel()).toBeVisible();
}

const layer = () => page.locator(".pins.placing");
const popover = () => page.getByRole("dialog", { name: "New comment" });

async function post(text: string) {
  await popover().getByPlaceholder("Write a comment…").fill(text);
  await popover().getByRole("button", { name: "Post", exact: true }).click();
}

async function addCommentInTheMiddle(text: string) {
  await layer().click();
  await post(text);
}

async function dragOnLayer(dx: number, dy: number) {
  const box = await layer().boundingBox();
  if (!box) throw new Error("no comment layer");
  const x = box.x + 40;
  const y = box.y + box.height - dy - 40;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 5 });
  await page.mouse.up();
}

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await openAs(page, ADMIN);
  api = page.request;
});

test.afterAll(async () => {
  await page.close();
});

test("a comment on a pdf deck gets a pin, a reply, and can be resolved", async () => {
  const id = await upload("Comments.pdf", slidesPdf, "application/pdf");
  await page.goto(`/decks/${id}`);
  await expect(page.locator(".stage canvas")).toBeVisible();
  await openPanel();

  await addCommentInTheMiddle("Price too high");
  await expect(pins()).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Comment 1" })).toBeVisible();
  await expect(panel().getByText("Price too high")).toBeVisible();

  await panel().getByRole("button", { name: "Reply", exact: true }).click();
  await panel().getByPlaceholder("Write a reply…").fill("Agreed");
  await panel().getByRole("button", { name: "Reply", exact: true }).click();
  await expect(panel().getByText("Agreed")).toBeVisible();

  await page.goto("/");
  await expect(openCommentsBadge(id)).toHaveAccessibleName("1 open comment");

  await page.goto(`/decks/${id}`);
  await expect(page.locator(".stage canvas")).toBeVisible();
  await openPanel();
  await panel().getByRole("button", { name: "Resolve" }).click();
  await expect(pins()).toHaveCount(0);

  await page.goto("/");
  await expect(deckCard(id)).toBeVisible();
  await expect(openCommentsBadge(id)).toHaveCount(0);
  await page.goto(`/decks/${id}`);
  await expect(page.locator(".stage canvas")).toBeVisible();
  await openPanel();

  await showResolved().click();
  await expect(pins()).toHaveCount(1);

  await page.reload();
  await expect(page.locator(".stage canvas")).toBeVisible();
  await expect(panel()).toBeHidden();
  await openPanel();
  await expect(showResolved()).toHaveAttribute("aria-checked", "false");
  await expect(pins()).toHaveCount(0);
  await showResolved().click();
  await expect(pins()).toHaveCount(1);
  await expect(panel().getByText("Price too high")).toBeVisible();
  await expect(panel().getByText("Agreed")).toBeVisible();
});

test("an html deck takes a comment on its layer, and shows no pins with the panel closed", async () => {
  const id = await upload("Comments.html", htmlDeck, "text/html");
  await page.goto(`/decks/${id}`);
  await expect(page.locator(".stage iframe")).toBeVisible();
  await expect(page.locator(".loadscr")).toBeHidden();
  await openPanel();

  await addCommentInTheMiddle("Price too high");
  await expect(pins()).toHaveCount(1);
  await expect(panel().getByText("Price too high")).toBeVisible();

  await panel().getByRole("button", { name: "Close comments" }).click();
  await expect(panel()).toBeHidden();
  await expect(pins()).toHaveCount(0);

  await openPanel();
  await layer().click();
  await expect(popover()).toBeVisible();
  await popover().locator("textarea").blur();
  await page.locator("body").press("c");
  await expect(panel()).toBeHidden();
  await expect(popover()).toBeHidden();
  await openPanel();
  await expect(popover()).toBeHidden();
});

test("a click drops a pin and a drag draws an area, both in one gesture", async () => {
  const id = await upload("Areas.pdf", slidesPdf, "application/pdf");
  await page.goto(`/decks/${id}`);
  await expect(page.locator(".stage canvas")).toBeVisible();
  await openPanel();
  await expect(panel().getByRole("button", { name: "+ Add" })).toHaveCount(0);
  await expect(
    panel().getByText("Click a spot or drag an area to comment.").first(),
  ).toBeVisible();

  await addCommentInTheMiddle("Pin note");
  await expect(panel().locator(".cthread").getByText("Pin note")).toBeVisible();
  await expect(pins()).toHaveCount(1);

  await dragOnLayer(120, 60);
  await expect(popover()).toBeVisible();
  await post("Box note");
  await expect(panel().locator(".cthread").getByText("Box note")).toBeVisible();
  const area = page.locator(".carea");
  await expect(area).toHaveCount(1);
  await expect(area.locator(".pin")).toHaveCount(1);
  const box = await area.boundingBox();
  expect(Math.abs((box?.width ?? 0) - 120)).toBeLessThanOrEqual(3);
  expect(Math.abs((box?.height ?? 0) - 60)).toBeLessThanOrEqual(3);

  await page.getByRole("button", { name: "Comment 1" }).click();
  await expect(panel().locator(".cthread.on")).toContainText("Pin note");
  await area.click({ position: { x: 80, y: 40 } });
  await expect(panel().locator(".cthread.on")).toContainText("Box note");

  // A drag that starts inside an area draws a new area there.
  const inside = { x: (box?.x ?? 0) + 60, y: (box?.y ?? 0) + 15 };
  await page.mouse.move(inside.x, inside.y);
  await page.mouse.down();
  await page.mouse.move(inside.x + 40, inside.y + 30, { steps: 5 });
  await page.mouse.up();
  await expect(page.locator(".carea.draft")).toHaveCount(1);
  // The draft is drawn in the writer's own colour, the one their posted area has.
  const colourOf = (selector: string) =>
    page
      .locator(selector)
      .evaluate((el) => getComputedStyle(el).getPropertyValue("--pc").trim());
  const draftColour = await colourOf(".carea.draft");
  expect(draftColour).toMatch(/^#[0-9a-f]{6}$/);
  expect(draftColour).toBe(await colourOf(".carea:not(.draft)"));
  await page.keyboard.press("Escape");
  await expect(page.locator(".carea.draft")).toHaveCount(0);

  await layer().focus();
  await page.keyboard.press("Enter");
  await expect(popover()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(popover()).toBeHidden();
  await expect(panel()).toBeVisible();
});

test("the comment box opens next to its mark and follows it", async () => {
  const id = await upload("Popover.pdf", slidesPdf, "application/pdf");
  await page.goto(`/decks/${id}`);
  await expect(page.locator(".stage canvas")).toBeVisible();
  await openPanel();

  await layer().click();
  await expect(popover()).toBeVisible();
  await expect(panel().getByPlaceholder("Write a comment…")).toHaveCount(0);
  await expectBesideDraft();

  // The box takes the keys at once, so typing never reaches the viewer's shortcuts.
  const first = await popover().boundingBox();
  await page.keyboard.type("Keep me");
  await expect(popover().getByPlaceholder("Write a comment…")).toHaveValue(
    "Keep me",
  );
  await expect(panel()).toBeVisible();

  // A new spot moves the draft, and the text stays.
  const spot = await layer().boundingBox();
  if (!spot) throw new Error("no comment layer");
  await layer().click({
    position: { x: spot.width / 2 - 150, y: spot.height / 2 },
  });
  await expect(popover().getByPlaceholder("Write a comment…")).toHaveValue(
    "Keep me",
  );
  await expect
    .poll(async () => (await popover().boundingBox())?.x)
    .not.toBe(first?.x);
  await expectBesideDraft();

  // A smaller window keeps the box beside its mark.
  await page.setViewportSize({ width: 900, height: 700 });
  await expectBesideDraft();

  // Turning the slide drops the draft and its box.
  await popover().locator("textarea").blur();
  await page.locator("body").press("ArrowRight");
  await expect(popover()).toBeHidden();
  await page.setViewportSize({ width: 1280, height: 720 });
});

// The box's near edge is within a few pixels of the draft pin's far edge, on either side.
async function expectBesideDraft() {
  await expect
    .poll(async () => {
      const pin = await page.locator(".pin.draft").boundingBox();
      const box = await popover().boundingBox();
      if (!pin || !box) return Number.POSITIVE_INFINITY;
      const onRight = Math.abs(box.x - (pin.x + pin.width));
      const onLeft = Math.abs(box.x + box.width - pin.x);
      return Math.min(onRight, onLeft);
    })
    .toBeLessThanOrEqual(24);
}
