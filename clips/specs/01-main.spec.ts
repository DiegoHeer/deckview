import { copyFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { card, deckList, phonePage } from "../lib/app";
import { encode, keepArgs } from "../lib/encode";
import { DECK, LINK_NAME, TITLE } from "../lib/files";
import {
  keepSegments,
  linkText,
  type MainManifest,
  type Span,
} from "../lib/manifest";
import { PEOPLE } from "../lib/people";
import { RAW, recordTimed } from "../lib/record";
import { signInAs } from "../lib/session";
import { tvPage } from "../lib/tv";

const PARTS = join(RAW, "parts");
const LAPTOP_TAIL = 0.8;

// The main clip, recorded as three real screens: Maya's laptop uploads and shares, the
// meeting-room TV opens the link and shows a remote QR code, her phone becomes the remote.
test("main: laptop, meeting-room TV and phone remote", async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  await signInAs(page, PEOPLE.maya);

  // The laptop. The upload and the deck page load are marked as waits to cut.
  let link = "";
  let qrShown = 0;
  const waits: Span[] = [];
  const laptop = await recordTimed(
    page,
    "parts/main-laptop-raw",
    async (h, at) => {
      await page.waitForTimeout(300);
      await h.drop([DECK.html], deckList(page));
      const dropped = at();
      const deck = card(page, TITLE.html);
      await expect(deck.locator("img")).toBeVisible({ timeout: 30_000 });
      waits.push([dropped, at()]);
      await h.click(deck.getByRole("link", { name: TITLE.html }).first());
      const clicked = at();
      await expect(page.locator("iframe")).toBeVisible();
      waits.push([clicked, at()]);

      await h.click(page.getByRole("button", { name: "Share" }));
      const dialog = page.getByRole("dialog");
      await h.click(dialog.getByRole("button", { name: "Create public link" }));
      await expect(dialog.getByRole("img", { name: "QR code" })).toBeVisible();
      qrShown = at();
      link = await dialog.getByLabel("Link address").inputValue();
    },
    { seed: 11, brisk: true },
  );
  // The camera pulls back right after the QR code shows, so the rest is dropped.
  const laptopSeconds = qrShown + LAPTOP_TAIL;
  const laptopFile = join(PARTS, "main-laptop.webm");
  await encode(
    keepArgs(laptop.path, laptopFile, keepSegments(laptopSeconds, waits)),
  );

  // The TV opens the link off camera, so its page load is never in the clip.
  const tv = await tvPage(browser);
  await tv.goto(link);
  await expect(tv.locator("iframe")).toBeVisible();
  await tv.waitForTimeout(600);
  const count = tv.locator(".vcount");
  const marks = { full: 0, key: 0, qr: 0, paired: 0, next: [] as number[] };
  let qrBox = { x: 0, y: 0, w: 0, h: 0 };
  let phoneRun = { path: "", startedAt: 0, next: [] as number[] };

  const tvRun = await recordTimed(
    tv,
    "parts/main-tv",
    async (h, at) => {
      await h.click(tv.getByRole("button", { name: "Full screen" }));
      marks.full = at();
      await tv.waitForTimeout(500);
      marks.key = at();
      await tv.keyboard.press("r");
      const dialog = tv.getByRole("dialog", { name: "Scan with your phone" });
      const code = dialog.locator("div.bg-white");
      await expect(code).toBeVisible();
      marks.qr = at();
      const box = await code.boundingBox();
      if (box) qrBox = { x: box.x, y: box.y, w: box.width, h: box.height };
      const url = await dialog.getByText("/remote/").textContent();
      // The director's scan scene plays over this hold.
      await tv.waitForTimeout(2300);

      const phone = await phonePage(browser);
      await phone.goto(new URL(url ?? "").pathname);
      const next = phone.getByRole("button", { name: "Next" });
      await expect(next).toBeVisible();
      await expect(dialog).toBeHidden();
      marks.paired = at();
      const phoneTimed = await recordTimed(
        phone,
        "parts/main-phone",
        async (p, phoneAt) => {
          await phone.waitForTimeout(300);
          for (const slide of [2, 3]) {
            await p.click(next);
            marks.next.push(at());
            phoneRun.next.push(phoneAt());
            await expect(count).toHaveText(`${slide} / 12`);
            await phone.waitForTimeout(500);
          }
        },
        { seed: 12, touch: true, brisk: true },
      );
      phoneRun = { ...phoneRun, ...phoneTimed };
      await phone.context().close();
      await tv.waitForTimeout(1200);
    },
    { seed: 13, brisk: true },
  );
  await tv.context().close();

  // Off camera: the later clips use the link by its short name.
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Link name").fill(LINK_NAME);
  await dialog.getByRole("button", { name: "Save name" }).click();
  await expect(dialog.getByLabel("Link address")).toHaveValue(
    new RegExp(`/s/${LINK_NAME}$`),
  );

  const manifest: MainManifest = {
    link: linkText(link),
    laptop: { file: laptopFile },
    tv: { file: tvRun.path, startedAt: tvRun.startedAt, ...marks },
    phone: {
      file: phoneRun.path,
      startedAt: phoneRun.startedAt,
      next: phoneRun.next,
    },
    qrBox,
  };
  writeFileSync(join(PARTS, "main.json"), JSON.stringify(manifest, null, 2));
  // Until the director page puts the three screens together.
  copyFileSync(laptopFile, join(RAW, "main.webm"));
});
