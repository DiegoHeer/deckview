import { expect, type Frame, type Page, test } from "@playwright/test";
import { NAV_SCRIPT } from "../src/lib/deck-serve/nav-script";
import type { NavDir } from "../src/lib/nav-dir";

// The nav script on its own, in a sandboxed iframe like the viewer uses.
// No server needed: the page is built with setContent.

type TestWindow = Window & {
  messages: { type: string }[];
  log: string[];
  Reveal: { calls: string[] };
};

const DECK_HOST = "http://deck.test";

const deckLog = `
  window.log = [];
  document.addEventListener("keydown", (e) => log.push(e.key + ":" + e.keyCode));
  document.addEventListener("click", () => log.push("click"));
`;

// srcdoc by default. served: from a real URL like the viewer's
// /d/<token>/index.html, which pushState needs (srcdoc pages refuse it).
async function openDeck(
  page: Page,
  body: string,
  head = "",
  served = false,
): Promise<Frame> {
  const deck = `<html><head><script>${deckLog}${head}</script></head>
    <body style="margin:0;height:100vh">${body}<script>${NAV_SCRIPT}</script></body></html>`;
  await page.setContent(`<html><body style="margin:0">
    <iframe id="deck" sandbox="allow-scripts" style="border:0;width:600px;height:400px"></iframe>
    <script>
      window.messages = [];
      addEventListener("message", (e) => messages.push(e.data));
    </script></body></html>`);
  if (served) {
    await page.route(`${DECK_HOST}/**`, (route) =>
      route.fulfill({ contentType: "text/html", body: deck }),
    );
  }
  await page.evaluate(
    ({ html, url }) => {
      const frame = document.getElementById("deck") as HTMLIFrameElement;
      if (url) frame.src = url;
      else frame.srcdoc = html;
    },
    { html: deck, url: served ? `${DECK_HOST}/d/t/index.html` : null },
  );
  const frame = page.frames()[1];
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as TestWindow).messages.length),
    )
    .toBeGreaterThan(0);
  return frame;
}

const navigate = (page: Page, dir: NavDir) =>
  page.evaluate(
    (d) =>
      (
        document.getElementById("deck") as HTMLIFrameElement
      ).contentWindow?.postMessage({ type: "dv:nav", dir: d }, "*"),
    dir,
  );

const goTo = (page: Page, key: string, index?: number) =>
  page.evaluate(
    ({ k, i }) =>
      (
        document.getElementById("deck") as HTMLIFrameElement
      ).contentWindow?.postMessage({ type: "dv:goto", key: k, index: i }, "*"),
    { k: key, i: index },
  );

const deckLogOf = (frame: Frame) =>
  frame.evaluate(() => (window as unknown as TestWindow).log);
// A finger moves from x 400 to x 100 across the deck.
const swipeLeft = (frame: Frame) =>
  frame.evaluate(() => {
    const touch = (x: number) =>
      new Touch({
        identifier: 1,
        target: document.body,
        clientX: x,
        clientY: 200,
      });
    document.dispatchEvent(
      new TouchEvent("touchstart", { touches: [touch(400)], bubbles: true }),
    );
    document.dispatchEvent(
      new TouchEvent("touchend", {
        changedTouches: [touch(100)],
        bubbles: true,
        cancelable: true,
      }),
    );
  });
const keyMessages = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as TestWindow).messages.filter(
      (m) => m.type === "dv:key",
    ),
  );

type Slide = { type: string; key: string; index?: number; count?: number };
const slideMessages = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as TestWindow).messages.filter(
        (m) => m.type === "dv:slide",
      ) as Slide[],
  );
const slideKeys = async (page: Page) =>
  (await slideMessages(page)).map((m) => m.key);
// Longer than the 400 ms re-check after a press.
const settle = (page: Page) => page.waitForTimeout(700);

test.describe("slide reports", () => {
  test("reports impress.js steps", async ({ page }) => {
    const impress = `document.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight") return;
      document.querySelector(".step.active").classList.remove("active");
      const b = document.getElementById("b");
      b.classList.add("active");
      b.dispatchEvent(new CustomEvent("impress:stepenter", { bubbles: true }));
    });`;
    await openDeck(
      page,
      `<div id="impress"><div class="step active" id="a"></div>
        <div class="step" id="b"></div><div class="step" id="c"></div></div>`,
      impress,
    );
    await navigate(page, "next");
    await expect
      .poll(() => slideMessages(page))
      .toContainEqual({ type: "dv:slide", key: "#b", index: 1, count: 3 });
  });

  const pushOnRight = `document.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") history.pushState({}, "", "2");
  });`;

  test("reports pushState slide routes", async ({ page }) => {
    await openDeck(page, "<p>deck</p>", pushOnRight, true);
    await navigate(page, "next");
    await expect.poll(() => slideKeys(page)).toEqual(["", "2"]);
  });

  test("reports back navigation", async ({ page }) => {
    const frame = await openDeck(page, "<p>deck</p>", pushOnRight, true);
    await navigate(page, "next");
    await expect.poll(() => slideKeys(page)).toEqual(["", "2"]);
    await frame.evaluate(() => history.back());
    await expect.poll(() => slideKeys(page)).toEqual(["", "2", ""]);
  });

  test("keeps working when the deck's pushState throws", async ({ page }) => {
    const badPush = `document.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight") return;
      try { history.pushState({}, "", "http://other.example/x"); } catch (_) {}
      location.hash = "#later";
    });`;
    await openDeck(page, "<p>deck</p>", badPush, true);
    await navigate(page, "next");
    await expect.poll(() => slideKeys(page)).toEqual(["", "#later"]);
  });

  test("reports the active slide block", async ({ page }) => {
    const move = `document.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight") return;
      const slides = [...document.querySelectorAll(".slide")];
      const at = slides.findIndex((s) => s.classList.contains("active"));
      slides[at].classList.remove("active");
      slides[at + 1].classList.add("active");
    });`;
    const style = `<style>.slide{height:100vh}.slide:not(.active){display:none}</style>`;
    await openDeck(
      page,
      `${style}<div class="slide active">1</div><div class="slide">2</div><div class="slide">3</div>`,
      move,
    );
    await expect
      .poll(() => slideMessages(page))
      .toEqual([{ type: "dv:slide", key: "slide-1", index: 0, count: 3 }]);
    await navigate(page, "next");
    await expect
      .poll(() => slideMessages(page))
      .toContainEqual({ type: "dv:slide", key: "slide-2", index: 1, count: 3 });
  });

  const sections = (n: number) =>
    Array.from(
      { length: n },
      (_, i) => `<section style="height:100vh">${i + 1}</section>`,
    ).join("");

  // Like many hand-made decks: the slides are stacked, faded by an own class,
  // and the shown slide's id is written into the address.
  const anchoredDeck = {
    body: `<style>.slide{position:absolute;inset:0;opacity:0}.slide.on{opacity:1}</style>
      <section class="slide on" id="cover">1</section>
      <section class="slide" id="agenda">2</section>
      <section class="slide" id="what">3</section>`,
    head: `const show = (to) => {
      document.querySelector(".slide.on").classList.remove("on");
      to.classList.add("on");
      history.replaceState(null, "", "#" + to.id);
    };
    document.addEventListener("keydown", (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      const slides = [...document.querySelectorAll(".slide")];
      const at = slides.findIndex((s) => s.classList.contains("on"));
      show(slides[Math.max(0, Math.min(at + step, slides.length - 1))]);
    });
    addEventListener("hashchange", () => {
      const to = document.querySelector(location.hash);
      if (to) show(to);
    });`,
  };

  test("keeps block keys when the deck writes a slide's id into the address", async ({
    page,
  }) => {
    await openDeck(page, anchoredDeck.body, anchoredDeck.head, true);
    await navigate(page, "next");
    await expect.poll(() => slideKeys(page)).toEqual(["slide-1", "slide-2"]);
    await navigate(page, "prev");
    await expect
      .poll(() => slideMessages(page))
      .toEqual([
        { type: "dv:slide", key: "slide-1", index: 0, count: 3 },
        { type: "dv:slide", key: "slide-2", index: 1, count: 3 },
        { type: "dv:slide", key: "slide-1", index: 0, count: 3 },
      ]);
  });

  test("dv:goto opens the id of a block", async ({ page }) => {
    await openDeck(page, anchoredDeck.body, anchoredDeck.head, true);
    await goTo(page, "slide-3", 2);
    await expect
      .poll(async () => (await slideKeys(page)).at(-1))
      .toBe("slide-3");
    await goTo(page, "slide-1", 0);
    await expect
      .poll(async () => (await slideKeys(page)).at(-1))
      .toBe("slide-1");
  });

  test("dv:goto presses arrows in a block deck without ids", async ({
    page,
  }) => {
    const move = `document.addEventListener("keydown", (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      const slides = [...document.querySelectorAll(".slide")];
      const at = slides.findIndex((s) => s.classList.contains("active"));
      slides[at].classList.remove("active");
      slides[at + step].classList.add("active");
    });`;
    const style = `<style>.slide:not(.active){display:none}</style>`;
    await openDeck(
      page,
      `${style}<div class="slide active">1</div><div class="slide">2</div><div class="slide">3</div>`,
      move,
    );
    await goTo(page, "slide-3", 2);
    await expect
      .poll(async () => (await slideKeys(page)).at(-1))
      .toBe("slide-3");
    expect(await slideKeys(page)).toEqual(["slide-1", "slide-2", "slide-3"]);
  });

  test("dv:goto scrolls a scroll deck to the slide", async ({ page }) => {
    await openDeck(page, sections(4));
    await goTo(page, "slide-3", 2);
    await expect
      .poll(async () => (await slideKeys(page)).at(-1))
      .toBe("slide-3");
  });

  test("dv:goto opens an address key", async ({ page }) => {
    await openDeck(page, "<p>deck</p>", "", true);
    await goTo(page, "#later");
    await expect.poll(() => slideKeys(page)).toEqual(["", "#later"]);
  });

  test("dv:goto drives reveal.js to the slide with that index", async ({
    page,
  }) => {
    const reveal = `window.Reveal = { calls: [], next() {}, prev() {}, on() {},
      slide(h, v) { this.calls.push("slide:" + h + ":" + v); },
      getSlides() { return ["a", "b", "c"]; },
      getIndices(s) { return { h: 1, v: s === "c" ? 1 : 0 }; } };`;
    const frame = await openDeck(page, "<p>deck</p>", reveal);
    await goTo(page, "#/1/1", 2);
    await expect
      .poll(() =>
        frame.evaluate(() => (window as unknown as TestWindow).Reveal.calls),
      )
      .toEqual(["slide:1:1"]);
  });

  test("dv:goto drives impress.js to the step with that index", async ({
    page,
  }) => {
    const impress = `window.calls = [];
      window.impress = () => ({ goto(step) { calls.push(step.id); } });`;
    const frame = await openDeck(
      page,
      `<div id="impress"><div class="step active" id="a"></div>
        <div class="step" id="b"></div><div class="step" id="c"></div></div>`,
      impress,
    );
    await goTo(page, "slide-3", 2);
    await expect
      .poll(() =>
        frame.evaluate(() => (window as unknown as { calls: string[] }).calls),
      )
      .toEqual(["c"]);
  });

  test("reports the slide block on screen in a scroll deck", async ({
    page,
  }) => {
    const frame = await openDeck(page, sections(3));
    await expect.poll(() => slideKeys(page)).toEqual(["slide-1"]);
    await frame.evaluate(() => scrollTo(0, innerHeight));
    await expect.poll(() => slideKeys(page)).toEqual(["slide-1", "slide-2"]);
  });

  test("does not count parts of a slide as slides", async ({ page }) => {
    const bullets = '<span class="slide-bullet">.</span>'.repeat(5);
    const slide = (cls: string) => `<div class="${cls}">${bullets}</div>`;
    await openDeck(
      page,
      slide("slide active") + slide("slide") + slide("slide"),
    );
    await expect
      .poll(() => slideMessages(page))
      .toEqual([{ type: "dv:slide", key: "slide-1", index: 0, count: 3 }]);
  });

  test("waits for reveal.js instead of guessing blocks", async ({ page }) => {
    const notReady = `window.Reveal = { next() {}, prev() {}, on() {} };`;
    await openDeck(page, sections(3), notReady);
    await settle(page);
    expect(await slideKeys(page)).toEqual([""]);
  });

  test("keeps slide keys within 200 characters", async ({ page }) => {
    const longPush = `document.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") history.pushState({}, "", "${"x".repeat(300)}");
    });`;
    await openDeck(page, "<p>deck</p>", longPush, true);
    await navigate(page, "next");
    await expect.poll(async () => (await slideKeys(page)).length).toBe(2);
    expect((await slideKeys(page))[1]).toHaveLength(200);
  });

  test("ignores a page with one block", async ({ page }) => {
    await openDeck(page, sections(1));
    await navigate(page, "next");
    await settle(page);
    expect(await slideKeys(page)).toEqual([""]);
  });

  test("sends only the empty key for a canvas-only deck", async ({ page }) => {
    const redraw = `document.addEventListener("keydown", () => {
      const c = document.querySelector("canvas").getContext("2d");
      c.fillStyle = "#" + Math.floor(Math.random() * 999);
      c.fillRect(0, 0, 100, 100);
    });`;
    await openDeck(page, '<canvas width="600" height="400"></canvas>', redraw);
    for (let i = 0; i < 3; i++) await navigate(page, "next");
    await settle(page);
    expect(await slideKeys(page)).toEqual([""]);
  });

  test("sends one message per change on a long page", async ({ page }) => {
    const frame = await openDeck(page, sections(50));
    for (const n of [1, 2, 3]) {
      await frame.evaluate((y) => scrollTo(0, y * innerHeight), n);
      await expect.poll(() => slideKeys(page)).toContain(`slide-${n + 1}`);
    }
    const keys = await slideKeys(page);
    expect(keys).toEqual([...new Set(keys)]);
    expect(keys).toEqual(["slide-1", "slide-2", "slide-3", "slide-4"]);
  });

  test("does not repeat an unchanged slide", async ({ page }) => {
    await openDeck(page, "<p>deck</p>");
    await navigate(page, "next");
    await navigate(page, "next");
    await settle(page);
    expect(await slideKeys(page)).toEqual([""]);
  });
});

test("dv:nav sends arrow keys with a keyCode", async ({ page }) => {
  const frame = await openDeck(page, "<p>deck</p>");
  await navigate(page, "next");
  await navigate(page, "prev");
  await expect
    .poll(() => deckLogOf(frame))
    .toEqual(["ArrowRight:39", "ArrowLeft:37"]);
});

test("dv:nav drives reveal.js through its API", async ({ page }) => {
  const reveal = `window.Reveal = { calls: [], next() { this.calls.push("next"); },
    prev() { this.calls.push("prev"); }, on() {} };`;
  const frame = await openDeck(page, "<p>deck</p>", reveal);
  await navigate(page, "next");
  await expect
    .poll(() =>
      frame.evaluate(() => (window as unknown as TestWindow).Reveal.calls),
    )
    .toEqual(["next"]);
  expect(await deckLogOf(frame)).toEqual([]);
});

test("dv:nav start and end send Home and End with a keyCode", async ({
  page,
}) => {
  const frame = await openDeck(page, "<p>deck</p>");
  await navigate(page, "end");
  await navigate(page, "start");
  await expect.poll(() => deckLogOf(frame)).toEqual(["End:35", "Home:36"]);
});

test("dv:nav start and end drive reveal.js through slide()", async ({
  page,
}) => {
  const reveal = `window.Reveal = { calls: [], next() {}, prev() {}, on() {},
    slide(h, v) { this.calls.push("slide:" + h + ":" + v); },
    getHorizontalSlides() { return [1, 2, 3, 4]; } };`;
  const frame = await openDeck(page, "<p>deck</p>", reveal);
  await navigate(page, "end");
  await navigate(page, "start");
  await expect
    .poll(() =>
      frame.evaluate(() => (window as unknown as TestWindow).Reveal.calls),
    )
    .toEqual(["slide:3:Infinity", "slide:0:0"]);
  expect(await deckLogOf(frame)).toEqual([]);
});

test("dv:nav start falls back to Home when reveal.js has no slide()", async ({
  page,
}) => {
  const reveal = `window.Reveal = { next() {}, prev() {}, on() {} };`;
  const frame = await openDeck(page, "<p>deck</p>", reveal);
  await navigate(page, "start");
  await expect.poll(() => deckLogOf(frame)).toEqual(["Home:36"]);
});

test("dv:nav end falls back to End when reveal.js has no getHorizontalSlides()", async ({
  page,
}) => {
  const reveal = `window.Reveal = { next() {}, prev() {}, on() {}, slide() {} };`;
  const frame = await openDeck(page, "<p>deck</p>", reveal);
  await navigate(page, "end");
  await expect.poll(() => deckLogOf(frame)).toEqual(["End:35"]);
});

test("dv:slide carries reveal.js notes as plain text", async ({ page }) => {
  const reveal = `window.Reveal = { next() {}, prev() {}, on() {},
    getSlideNotes() { return "<p>One</p><style>p{}</style><p>Two<br>Three</p>"; } };`;
  await openDeck(page, "<p>deck</p>", reveal);
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as unknown as TestWindow).messages
          .filter((m) => m.type === "dv:slide")
          .map((m) => (m as { notes?: string }).notes),
      ),
    )
    .toContain("One\nTwo\nThree");
});

test("typing f in a form field does not ask for full screen", async ({
  page,
}) => {
  const frame = await openDeck(page, '<input id="name">');
  await frame.locator("#name").press("f");
  await frame.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.keyboard.press("Control+f");
  expect(await keyMessages(page)).toEqual([]);
  await page.keyboard.press("f");
  await expect
    .poll(() => keyMessages(page))
    .toEqual([{ type: "dv:key", key: "f" }]);
});

test.describe("touch", () => {
  test.use({ hasTouch: true });

  test("a tap on the deck's own clickable item reaches it", async ({
    page,
  }) => {
    const frame = await openDeck(
      page,
      '<div id="chart" onclick="log.push(\'chart\')" style="position:absolute;right:0;width:100px;height:100px"></div>',
    );
    await page.touchscreen.tap(560, 50);
    await expect.poll(() => deckLogOf(frame)).toContain("chart");
    expect(await deckLogOf(frame)).not.toContain("ArrowRight:39");
  });

  test("a tap on the right edge moves one slide and sends no click", async ({
    page,
  }) => {
    const frame = await openDeck(page, "<p>deck</p>");
    await page.touchscreen.tap(560, 200);
    await expect.poll(() => deckLogOf(frame)).toEqual(["ArrowRight:39"]);
  });

  test("a swipe moves one slide", async ({ page }) => {
    const frame = await openDeck(page, "<p>deck</p>");
    await swipeLeft(frame);
    await expect.poll(() => deckLogOf(frame)).toEqual(["ArrowRight:39"]);
  });

  test("a swipe on a deck that swipes on its own moves one slide", async ({
    page,
  }) => {
    const ownSwipe = `
      let x0 = 0;
      document.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; });
      document.addEventListener("touchend", (e) => {
        if (x0 - e.changedTouches[0].clientX > 40) {
          location.hash = "#" + (Number(location.hash.slice(1) || 1) + 1);
        }
      });`;
    const frame = await openDeck(
      page,
      '<section id="1">one</section><section id="2">two</section><section id="3">three</section>',
      ownSwipe,
    );
    await swipeLeft(frame);
    await frame.waitForTimeout(500);
    expect(await frame.evaluate(() => location.hash)).toBe("#2");
    expect(await deckLogOf(frame)).toEqual([]);
  });

  test("two quick swipes move two slides", async ({ page }) => {
    const arrows = `
      document.addEventListener("keydown", (e) => {
        if (e.key === "ArrowRight") {
          location.hash = "#" + (Number(location.hash.slice(1) || 1) + 1);
        }
      });`;
    const frame = await openDeck(
      page,
      '<section id="1">one</section><section id="2">two</section><section id="3">three</section>',
      arrows,
    );
    await swipeLeft(frame);
    await swipeLeft(frame);
    await expect.poll(() => frame.evaluate(() => location.hash)).toBe("#3");
  });

  test("a swipe on a deck that moves on touchstart moves one slide", async ({
    page,
  }) => {
    const moveOnTouch = `
      document.addEventListener("touchstart", () => {
        location.hash = "#" + (Number(location.hash.slice(1) || 1) + 1);
      });`;
    const frame = await openDeck(
      page,
      '<section id="1">one</section><section id="2">two</section><section id="3">three</section>',
      moveOnTouch,
    );
    await swipeLeft(frame);
    await frame.waitForTimeout(500);
    expect(await deckLogOf(frame)).toEqual([]);
  });

  test("a swipe on a deck with a slow slide animation moves one slide", async ({
    page,
  }) => {
    const slider = `
      let at = 0;
      document.addEventListener("touchend", () => {
        at += 1;
        const track = document.getElementById("track");
        track.style.transform = "translateX(" + -600 * at + "px)";
      });`;
    const slides = ["one", "two", "three"]
      .map((t) => `<section style="flex:0 0 600px;height:400px">${t}</section>`)
      .join("");
    const frame = await openDeck(
      page,
      `<div style="overflow:hidden;width:600px"><div id="track" style="display:flex;transition:transform 400ms linear">${slides}</div></div>`,
      slider,
    );
    await swipeLeft(frame);
    await frame.waitForTimeout(800);
    expect(await deckLogOf(frame)).toEqual([]);
  });

  test("a swipe on a reveal.js deck is left to reveal.js", async ({ page }) => {
    const reveal = `window.Reveal = { calls: [], next() { this.calls.push("next"); },
      prev() { this.calls.push("prev"); }, on() {} };`;
    const frame = await openDeck(page, "<p>deck</p>", reveal);
    await swipeLeft(frame);
    await frame.waitForTimeout(500);
    expect(
      await frame.evaluate(
        () => (window as unknown as TestWindow).Reveal.calls,
      ),
    ).toEqual([]);
    expect(await deckLogOf(frame)).toEqual([]);
  });
});
