import type { Page } from "@playwright/test";
import type { Point } from "./pointer-path";

/** The pointer position saved before a page load, or null. */
export function restorePoint(saved: string | null): Point | null {
  try {
    const p = JSON.parse(saved ?? "null");
    return typeof p?.x === "number" && typeof p?.y === "number"
      ? { x: p.x, y: p.y }
      : null;
  } catch {
    return null;
  }
}

/** The label of a dragged file: "Northwind proposal.pptx" → PPTX tag, name. */
export function fileCard(label: string): { tag: string; name: string } {
  const dot = label.lastIndexOf(".");
  return {
    tag: label.slice(dot + 1).toUpperCase(),
    name: label.slice(0, dot),
  };
}

// Runs inside the recorded page. It draws only; the Human helper moves it, because
// mouse events over the deck's iframe never reach this document.
function inPage(restore: typeof restorePoint, card: typeof fileCard) {
  const w = window as unknown as Record<string, unknown>;
  if (window.top !== window || w.__dvPoint) return;
  const KEY = "dv-pointer";
  // A blank page (about:blank) refuses storage; the pointer then just starts fresh.
  const store = (value?: string) => {
    try {
      if (value === undefined) return sessionStorage.getItem(KEY);
      sessionStorage.setItem(KEY, value);
    } catch {}
    return null;
  };
  // Hidden until the first move, unless a page before this one showed it.
  let at = restore(store());
  let raisedOver = -1;

  const root = document.createElement("div");
  root.setAttribute("popover", "manual");
  root.setAttribute("data-dv-pointer", "");
  root.style.cssText =
    "position:fixed;inset:auto;left:0;top:0;width:0;height:0;margin:0;padding:0;border:0;background:none;overflow:visible;pointer-events:none;";
  root.innerHTML =
    '<div data-card style="display:none;position:absolute;left:-20px;top:-30px;width:74px;height:92px;border-radius:6px;background:#fff;box-shadow:0 8px 24px rgba(0,0,0,.35);font:600 9px/1.25 system-ui,sans-serif;color:#18181b;padding:10px 8px;box-sizing:border-box"><span data-tag style="display:inline-block;background:#f97316;color:#fff;border-radius:3px;padding:2px 4px;margin-bottom:8px"></span><div data-name></div></div>' +
    '<svg data-arrow width="22" height="30" viewBox="0 0 22 30" style="position:absolute;left:-2px;top:-2px;transform-origin:2px 2px;overflow:visible"><path d="M2 2 L2 24 L8 18.5 L12 28 L16 26.3 L12 17 L20 17 Z" fill="#fff" stroke="#000" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  const arrow = root.querySelector("[data-arrow]") as SVGElement;
  const cardEl = root.querySelector("[data-card]") as HTMLElement;

  // Modal dialogs and full screen sit in the top layer: open the pointer again after
  // them, so it stays above.
  const raise = () => {
    if (!root.isConnected) document.documentElement.append(root);
    const over = document.querySelectorAll(
      "dialog:modal, :popover-open, :fullscreen",
    ).length;
    const open = root.matches(":popover-open");
    if (open && over - 1 === raisedOver) return;
    if (open) root.hidePopover();
    root.showPopover();
    raisedOver = over - (open ? 1 : 0);
  };
  const draw = () => {
    if (!at) return;
    raise();
    root.style.transform = `translate(${at.x}px, ${at.y}px)`;
  };

  w.__dvWhere = () => at;
  w.__dvPoint = (x: number, y: number) => {
    at = { x, y };
    store(JSON.stringify(at));
    draw();
  };
  w.__dvPress = () => {
    draw();
    arrow.animate(
      [
        { transform: "scale(1)" },
        { transform: "scale(.86)" },
        { transform: "scale(1)" },
      ],
      { duration: 180 },
    );
    const ring = document.createElement("div");
    ring.style.cssText =
      "position:absolute;left:-13px;top:-13px;width:26px;height:26px;border-radius:50%;border:2px solid rgba(255,255,255,.85);box-shadow:0 0 0 1px rgba(0,0,0,.25)";
    root.prepend(ring);
    ring
      .animate(
        [
          { transform: "scale(.4)", opacity: 1 },
          { transform: "scale(1.5)", opacity: 0 },
        ],
        { duration: 450, easing: "ease-out" },
      )
      .finished.then(() => ring.remove());
  };
  w.__dvCarry = (label: string | null) => {
    cardEl.style.display = label ? "block" : "none";
    if (!label) return;
    const { tag, name } = card(label);
    (cardEl.querySelector("[data-tag]") as HTMLElement).textContent = tag;
    (cardEl.querySelector("[data-name]") as HTMLElement).textContent = name;
    draw();
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", draw, { once: true });
  } else {
    draw();
  }
}

/** Browser code that draws the recorded pointer; see inPage. */
export function pointerScript(): string {
  return `(${inPage})(${restorePoint}, ${fileCard});`;
}

/** Draws the pointer in this page and in every page it loads next. */
export async function installPointer(page: Page): Promise<void> {
  const script = pointerScript();
  await page.addInitScript(script);
  await page.evaluate(script);
}
