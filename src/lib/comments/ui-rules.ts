import type { Mark } from "./gesture";

type Slide = { key: string; index?: number };

export type Draft = Mark & {
  slideKey: string;
  slideIndex: number | null;
  body: string;
};
export type EscapeStep = "cancel" | "close" | "pass";
export type ToggleStep = "open" | "focus-draft" | "close";

export function draftAt(slide: Slide, mark: Mark): Draft {
  return moveDraft({ body: "" }, slide, mark);
}

export function moveDraft(
  draft: Pick<Draft, "body">,
  slide: Slide,
  mark: Mark,
): Draft {
  const { x, y, w, h } = mark;
  return {
    x,
    y,
    w,
    h,
    slideKey: slide.key,
    slideIndex: slide.index ?? null,
    body: draft.body,
  };
}

export function hasTypedText(draft: Draft | null): boolean {
  return draft !== null && draft.body.trim() !== "";
}

const CONTROLS = "button, textarea, input, [role=menu]";

// A click on a control inside a thread card belongs to that control, not to the card.
export function isControlClick(target: EventTarget | null): boolean {
  const el = target as Pick<Element, "closest"> | null;
  return !!el?.closest?.(CONTROLS);
}

// C opens the panel and closes it again, unless that would hide typed text.
export function toggleStep(state: {
  open: boolean;
  draft: Draft | null;
}): ToggleStep {
  if (!state.open) return "open";
  return hasTypedText(state.draft) ? "focus-draft" : "close";
}

// Esc peels one layer: the draft, then the panel, then whatever the viewer does.
export function escapeStep(state: {
  showing: boolean;
  draft: Draft | null;
}): EscapeStep {
  if (!state.showing) return "pass";
  return state.draft ? "cancel" : "close";
}
