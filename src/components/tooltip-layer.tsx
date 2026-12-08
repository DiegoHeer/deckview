"use client";

import { useEffect } from "react";

const TARGET = "[data-tip],button[aria-label],[role=button][aria-label]";
const DELAY = 350;
const GAP = 8;

// One tooltip for the whole app: hover (after a delay) or keyboard focus shows
// the control's data-tip (else aria-label), with data-k as its key. Never on touch.
export function TooltipLayer() {
  useEffect(() => {
    const tip = createTip();
    let shownFor: Element | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let ownDescribedBy: string | null = null;

    function hide() {
      clearTimeout(timer);
      if (!shownFor) return;
      if (ownDescribedBy === null) shownFor.removeAttribute("aria-describedby");
      else shownFor.setAttribute("aria-describedby", ownDescribedBy);
      shownFor = null;
      if (tip.matches(":popover-open")) tip.hidePopover();
      tip.remove();
    }

    function show(el: Element) {
      const text = tipText(el);
      if (!text) return;
      hide();
      tip.replaceChildren(text);
      const key = el.getAttribute("data-k");
      if (key) tip.append(kbd(key));
      // A modal dialog makes everything outside it inert, the tooltip too.
      (el.closest("dialog[open]") ?? document.body).append(tip);
      tip.showPopover();
      place(tip, el.getBoundingClientRect());
      shownFor = el;
      ownDescribedBy = el.getAttribute("aria-describedby");
      el.setAttribute(
        "aria-describedby",
        [ownDescribedBy, tip.id].filter(Boolean).join(" "),
      );
    }

    const onPointerOver = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const el = targetOf(e.target);
      if (el && el === shownFor) return;
      hide();
      if (el) timer = setTimeout(() => el.isConnected && show(el), DELAY);
    };
    const onPointerOut = (e: PointerEvent) => {
      if (!e.relatedTarget) hide();
    };
    const onFocusIn = (e: FocusEvent) => {
      const el = targetOf(e.target);
      if (el && (e.target as Element).matches(":focus-visible")) show(el);
    };
    const gone = new MutationObserver(() => {
      if (shownFor && !shownFor.isConnected) hide();
    });
    gone.observe(document.body, { childList: true, subtree: true });

    const hiders = ["pointerdown", "focusout", "scroll", "keydown"] as const;
    document.addEventListener("pointerover", onPointerOver);
    document.addEventListener("pointerout", onPointerOut);
    for (const ev of hiders) document.addEventListener(ev, hide, true);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      hide();
      gone.disconnect();
      document.removeEventListener("pointerover", onPointerOver);
      document.removeEventListener("pointerout", onPointerOut);
      document.removeEventListener("focusin", onFocusIn);
      for (const ev of hiders) document.removeEventListener(ev, hide, true);
    };
  }, []);
  return null;
}

function createTip() {
  const tip = document.createElement("div");
  tip.id = "tooltip";
  tip.className = "tip";
  tip.setAttribute("role", "tooltip");
  tip.popover = "manual";
  return tip;
}

function kbd(key: string) {
  const el = document.createElement("kbd");
  el.textContent = key;
  return el;
}

function targetOf(node: EventTarget | null): Element | null {
  return node instanceof Element ? node.closest(TARGET) : null;
}

function tipText(el: Element) {
  return el.getAttribute("data-tip") || el.getAttribute("aria-label");
}

// Above the control, centred; below when there is no room. Always inside the window.
function place(tip: HTMLElement, r: DOMRect) {
  const w = tip.offsetWidth;
  const h = tip.offsetHeight;
  const x = clamp(r.left + r.width / 2 - w / 2, innerWidth - w);
  let y = r.top - h - GAP;
  if (y < GAP) y = r.bottom + GAP;
  tip.style.left = `${x}px`;
  tip.style.top = `${clamp(y, innerHeight - h)}px`;
}

function clamp(value: number, max: number) {
  return Math.max(GAP, Math.min(max - GAP, value));
}
