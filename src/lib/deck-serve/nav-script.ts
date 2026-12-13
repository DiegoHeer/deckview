// Runs inside every deck page (sandboxed, opaque origin). Messages: see protocol.ts.
import { MAX_NOTES } from "./protocol";

export const NAV_SCRIPT = `(() => {
  const parent = window.parent;
  if (parent === window) return;
  const post = (message) => parent.postMessage(message, "*");

  const KEY_CODES = { ArrowRight: 39, ArrowLeft: 37, Home: 36, End: 35 };
  const press = (key) => {
    const target = document.activeElement || document.body;
    for (const type of ["keydown", "keyup"]) {
      const event = new KeyboardEvent(type, { key, code: key, bubbles: true, cancelable: true });
      // Older deck libraries read keyCode/which, which the constructor leaves at 0.
      for (const name of ["keyCode", "which"]) {
        Object.defineProperty(event, name, { get: () => KEY_CODES[key] });
      }
      target.dispatchEvent(event);
    }
  };
  const reveal = () => {
    const r = window.Reveal;
    return r && typeof r.next === "function" ? r : null;
  };
  const next = () => (reveal() ? reveal().next() : press("ArrowRight"));
  const prev = () => (reveal() ? reveal().prev() : press("ArrowLeft"));
  const jump = (toEnd) => {
    const r = reveal();
    const canSlide =
      r && typeof r.slide === "function" && typeof r.getHorizontalSlides === "function";
    if (!canSlide) return press(toEnd ? "End" : "Home");
    // reveal.js clamps the vertical index, so Infinity lands on the last slide of the column.
    if (toEnd) r.slide(r.getHorizontalSlides().length - 1, Infinity);
    else r.slide(0, 0);
  };
  const MOVES = { next, prev, start: () => jump(false), end: () => jump(true) };

  // A deck's own <base> may point elsewhere, so the library sits next to this script.
  const captureLibrarySrc = document.currentScript.src.replace(/nav\\.js$/, "capture.js");
  let captureLibrary = null;
  const loadCaptureLibrary = () => {
    if (!captureLibrary) {
      captureLibrary = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = captureLibrarySrc;
        script.onload = resolve;
        script.onerror = () => reject(new Error("capture.js did not load"));
        document.head.appendChild(script);
      });
    }
    return captureLibrary;
  };
  const THUMB_WIDTH = 640;
  const SETTLE_MS = 300;
  const captureView = async () => {
    await loadCaptureLibrary();
    await document.fonts.ready;
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    const shot = await window.snapdom(document.documentElement, { embedFonts: true });
    const page = await shot.toCanvas();
    // The page can be taller or wider than the frame: keep only what a viewer sees first.
    const scale = page.width / Math.max(innerWidth, document.documentElement.scrollWidth);
    const view = document.createElement("canvas");
    view.width = THUMB_WIDTH;
    view.height = Math.round((THUMB_WIDTH * innerHeight) / innerWidth);
    view.getContext("2d").drawImage(
      page, 0, 0, innerWidth * scale, innerHeight * scale, 0, 0, view.width, view.height,
    );
    return new Promise((resolve, reject) =>
      view.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no picture"))), "image/png"),
    );
  };
  const answerCapture = () =>
    captureView().then(
      (blob) => post({ type: "dv:capture", blob }),
      () => post({ type: "dv:capture-failed" }),
    );

  window.addEventListener("message", (event) => {
    if (event.source !== parent) return;
    const data = event.data;
    if (data && data.type === "dv:nav" && Object.prototype.hasOwnProperty.call(MOVES, data.dir)) {
      MOVES[data.dir]();
      recheckSoon();
    }
    if (data && data.type === "dv:goto" && typeof data.key === "string") {
      goTo(data.key, Number.isInteger(data.index) ? data.index : undefined);
      recheckSoon();
    }
    if (data && data.type === "dv:capture") answerCapture();
  });

  // Slide detection, first check that answers wins. Each check may throw on
  // an odd deck; it then falls through to the next.
  const attempt = (check) => {
    try {
      return check();
    } catch (_) {
      return null;
    }
  };
  const revealSlide = () => {
    const r = window.Reveal;
    if (!r || typeof r.getTotalSlides !== "function") return null;
    return { key: location.hash, index: r.getSlidePastCount(), count: r.getTotalSlides() };
  };
  const impressSlide = () => {
    const steps = Array.from(document.querySelectorAll("#impress .step"));
    const index = steps.findIndex((step) => step.classList.contains("active"));
    if (index === -1) return null;
    const id = steps[index].id;
    return { key: id ? "#" + id : "step-" + (index + 1), index, count: steps.length };
  };
  // Hash only, as long as path and query stay as loaded (hash decks keep their
  // keys); else the path from the deck's folder, plus query and hash.
  const loadPath = location.pathname;
  const loadSearch = location.search;
  const loadFolder = loadPath.slice(0, loadPath.lastIndexOf("/") + 1);
  const urlKey = () => {
    const { pathname, search, hash } = location;
    if (pathname === loadPath && search === loadSearch) return hash;
    const path = pathname.startsWith(loadFolder) ? pathname.slice(loadFolder.length) : pathname;
    return path + search + hash;
  };
  // The largest group of slide-like siblings (at least 2) is the slide list.
  const slideBlocks = () => {
    const groups = new Map();
    for (const el of document.querySelectorAll('section, [class*="slide"]')) {
      // "slide" or "swiper-slide", not parts like "slide-bullet".
      const named = Array.from(el.classList).some((name) => /(^|-)slide$/.test(name));
      if (el.tagName !== "SECTION" && !named) continue;
      const group = groups.get(el.parentElement) || [];
      group.push(el);
      groups.set(el.parentElement, group);
    }
    let best = [];
    for (const group of groups.values()) if (group.length > best.length) best = group;
    return best.length >= 2 ? best : [];
  };
  const isShown = (el) => {
    if (el.hidden || el.getAttribute("aria-hidden") === "true") return false;
    const style = getComputedStyle(el);
    return style.display !== "none" && style.visibility !== "hidden";
  };
  const isMarked = (el) =>
    ["active", "present", "current"].some((name) => el.classList.contains(name)) ||
    el.hasAttribute("aria-current");
  const visibleArea = (el) => {
    const box = el.getBoundingClientRect();
    const width = Math.min(box.right, innerWidth) - Math.max(box.left, 0);
    const height = Math.min(box.bottom, innerHeight) - Math.max(box.top, 0);
    return width > 0 && height > 0 ? width * height : 0;
  };
  // The block the address names, e.g. #agenda; -1 when it names none.
  const namedBlock = (blocks) => {
    const key = urlKey();
    if (!key.startsWith("#")) return -1;
    return blocks.indexOf(document.getElementById(decodeURIComponent(key.slice(1))));
  };
  // -1 when none: the marked block, else the one the address names while it is
  // on screen, else the shown one covering most of the view.
  const activeBlock = (blocks) => {
    const marked = blocks.findIndex((el) => isShown(el) && isMarked(el));
    if (marked !== -1) return marked;
    const named = namedBlock(blocks);
    if (named !== -1 && visibleArea(blocks[named]) > 0) return named;
    let best = -1;
    let bestArea = 0;
    blocks.forEach((el, index) => {
      const area = isShown(el) ? visibleArea(el) : 0;
      if (area > bestArea) [best, bestArea] = [index, area];
    });
    return best;
  };
  const blockSlide = () => {
    const blocks = slideBlocks();
    const index = activeBlock(blocks);
    if (index === -1) return null;
    return { key: "slide-" + (index + 1), index, count: blocks.length };
  };

  // Once the address has changed, the deck routes its slides: blocks no longer count.
  const loadKey = urlKey();
  let addressMoved = false;
  const addressSlide = () => {
    const key = urlKey();
    if (key !== loadKey) addressMoved = true;
    // An address that names a block is that block's slide: it keeps the block key.
    if (!addressMoved || namedBlock(slideBlocks()) !== -1) return null;
    return { key };
  };
  // A deck tool that has not started yet must not get a guessed block slide.
  const knownTool = () => !!window.Reveal || !!document.getElementById("impress");
  const currentSlide = () =>
    attempt(revealSlide) ||
    attempt(impressSlide) ||
    attempt(addressSlide) ||
    (!knownTool() && attempt(blockSlide)) || { key: urlKey() };

  // reveal.js gives notes as HTML; the phone shows plain text only.
  const notesText = (html) => {
    const doc = new DOMParser().parseFromString(html, "text/html");
    doc.querySelectorAll("script, style").forEach((el) => el.remove());
    doc.querySelectorAll("br").forEach((br) => br.replaceWith("\\n"));
    doc.querySelectorAll("p, li, div, h1, h2, h3, h4, h5, h6").forEach((el) => el.append("\\n"));
    return (doc.body.textContent || "").replace(/\\n{3,}/g, "\\n\\n").trim().slice(0, ${MAX_NOTES});
  };
  const revealNotes = () => {
    const r = window.Reveal;
    if (!r || typeof r.getSlideNotes !== "function") return "";
    const html = r.getSlideNotes();
    return typeof html === "string" && html ? notesText(html) : "";
  };

  // A goto tries the deck's own API, then the slide's address, then arrow presses.
  const STEP_MS = 80;
  const stepTo = (index, tries) => {
    const now = attempt(blockSlide);
    if (!now || now.index === index || tries <= 0) return;
    if (now.index < index) next();
    else prev();
    setTimeout(() => stepTo(index, tries - 1), STEP_MS);
  };
  const revealTo = (index) => {
    const r = reveal();
    if (!r || typeof r.getSlides !== "function" || typeof r.getIndices !== "function") return false;
    const target = r.getSlides()[index];
    if (!target) return false;
    const { h, v } = r.getIndices(target);
    r.slide(h, v);
    return true;
  };
  const blockTo = (index) => {
    const blocks = slideBlocks();
    const block = blocks[index];
    if (!block) return;
    if (block.id) location.hash = "#" + block.id;
    else block.scrollIntoView();
    setTimeout(() => stepTo(index, blocks.length), STEP_MS);
  };
  const impressTo = (index) => {
    const step = document.querySelectorAll("#impress .step")[index];
    if (!step || typeof window.impress !== "function") return false;
    window.impress().goto(step);
    return true;
  };
  const goTo = (key, index) => {
    if (index !== undefined && attempt(() => revealTo(index))) return;
    if (index !== undefined && attempt(() => impressTo(index))) return;
    if (key.startsWith("#")) location.hash = key;
    else if (key.startsWith("slide-") && index !== undefined) blockTo(index);
  };

  let lastReport = null;
  const reportSlide = () => {
    const slide = currentSlide();
    // The server refuses longer keys.
    slide.key = slide.key.slice(0, 200);
    const notes = attempt(revealNotes) || "";
    const signature = [slide.key, slide.index, slide.count, notes].join("|");
    if (signature === lastReport) return;
    lastReport = signature;
    const message = { type: "dv:slide", key: slide.key };
    if (slide.index !== undefined) message.index = slide.index;
    if (slide.count !== undefined) message.count = slide.count;
    if (notes) message.notes = notes;
    post(message);
  };
  // At most one check per frame, however many triggers fire.
  let checkPending = false;
  const checkSlide = () => {
    if (checkPending) return;
    checkPending = true;
    requestAnimationFrame(() => {
      checkPending = false;
      reportSlide();
    });
  };
  // A press is never a slide by itself: it only asks for a new look once
  // the deck's transition is done.
  const RECHECK_MS = 400;
  const recheckSoon = () => setTimeout(checkSlide, RECHECK_MS);

  // Decks like Slidev route slides with the History API. The original runs
  // first, so a deck that relies on its errors still gets them.
  for (const name of ["pushState", "replaceState"]) {
    attempt(() => {
      const original = history[name];
      history[name] = function (...args) {
        const result = original.apply(this, args);
        checkSlide();
        return result;
      };
    });
  }
  window.addEventListener("popstate", checkSlide);
  window.addEventListener("hashchange", checkSlide);
  document.addEventListener("impress:stepenter", checkSlide);
  document.addEventListener("keydown", recheckSoon);
  document.addEventListener("click", recheckSoon);
  document.addEventListener("scroll", checkSlide, { capture: true, passive: true });
  attempt(() =>
    new MutationObserver(checkSlide).observe(document.body || document.documentElement, {
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "hidden", "aria-hidden", "aria-current", "style"],
    }),
  );
  window.addEventListener("load", () => {
    reportSlide();
    const reveal = window.Reveal;
    if (reveal && typeof reveal.on === "function") {
      reveal.on("slidechanged", reportSlide);
      reveal.on("ready", reportSlide);
    }
  });

  const isEditable = (el) =>
    el instanceof Element &&
    (el.closest("input, textarea, select") !== null || el.isContentEditable);
  document.addEventListener("keydown", (event) => {
    if (!event.isTrusted || isEditable(event.target)) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "f" || event.key === "F") post({ type: "dv:key", key: "f" });
    if (event.key === "r" || event.key === "R") post({ type: "dv:key", key: "r" });
    if ((event.key === "c" || event.key === "C") && !event.defaultPrevented)
      post({ type: "dv:key", key: "c" });
    if (event.key === "Escape") post({ type: "dv:key", key: "Escape" });
  });

  let lastMove = 0;
  document.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    const now = Date.now();
    if (now - lastMove < 200) return;
    lastMove = now;
    post({ type: "dv:move" });
  });

  const INTERACTIVE = [
    "a", "button", "input", "select", "textarea", "label", "summary", "details",
    "video", "audio", "canvas", "iframe", "[onclick]", "[tabindex]",
    "[role=button]", "[role=link]", "[contenteditable]",
  ].join(", ");
  // Many decks swipe on their own. Move only when the deck did not move by itself.
  const SWIPE_SETTLE_MS = 100;
  const slideKey = () => attempt(currentSlide)?.key;
  const SWIPE_MAX_WAIT_MS = 600;
  // A slide animation still running may not show its new slide yet: wait for
  // it, but not for endless ones and not longer than SWIPE_MAX_WAIT_MS.
  const animationsDone = () => {
    const running = attempt(() =>
      document.getAnimations().filter(
        (a) => a.playState === "running" && a.effect &&
          a.effect.getComputedTiming().iterations !== Infinity,
      ),
    ) || [];
    const cap = new Promise((done) => setTimeout(done, SWIPE_MAX_WAIT_MS));
    return Promise.race([Promise.allSettled(running.map((a) => a.finished)), cap]);
  };
  let pendingSwipe = null;
  const swipe = (move, before) => {
    const check = () => {
      if (pendingSwipe !== check) return;
      pendingSwipe = null;
      if (slideKey() === before) move();
    };
    pendingSwipe = check;
    setTimeout(() => animationsDone().then(check), SWIPE_SETTLE_MS);
  };
  let start = null;
  // Capture on window: the slide is read before any deck handler can move it.
  window.addEventListener("touchstart", (event) => {
    // A quick second swipe first settles the one before it.
    if (pendingSwipe) pendingSwipe();
    const touch = event.touches.length === 1 ? event.touches[0] : null;
    start = touch && {
      x: touch.clientX,
      y: touch.clientY,
      target: event.target,
      slide: slideKey(),
    };
  }, { capture: true, passive: true });
  document.addEventListener("touchend", (event) => {
    if (!start || event.changedTouches.length !== 1) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    const { target, slide } = start;
    start = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      // reveal.js swipes on its own; a second move here would skip a slide.
      if (reveal()) return;
      event.preventDefault();
      swipe(dx < 0 ? next : prev, slide);
      return;
    }
    if (Math.abs(dx) >= 10 || Math.abs(dy) >= 10) return;
    if (target instanceof Element && target.closest(INTERACTIVE)) return;
    // preventDefault stops the click that would follow, so a deck that also
    // advances on click does not move two slides.
    event.preventDefault();
    const x = touch.clientX / window.innerWidth;
    if (x < 0.3) prev();
    else if (x > 0.7) next();
    else post({ type: "dv:tap" });
  }, { passive: false });
})();
`;
