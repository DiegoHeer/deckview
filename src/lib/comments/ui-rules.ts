type Slide = { key: string; index?: number };
type Spot = { x: number; y: number };

export type Draft = Spot & {
  slideKey: string;
  slideIndex: number | null;
  body: string;
};
export type EscapeStep = "cancel" | "close" | "pass";

export function draftAt(slide: Slide, spot: Spot): Draft {
  return {
    ...spot,
    slideKey: slide.key,
    slideIndex: slide.index ?? null,
    body: "",
  };
}

// A draft with typed text is never replaced by a new place mode.
export function hasTypedText(draft: Draft | null): boolean {
  return draft !== null && draft.body.trim() !== "";
}

const CONTROLS = "button, textarea, input, [role=menu]";

// A click on a control inside a thread card belongs to that control, not to the card.
export function isControlClick(target: EventTarget | null): boolean {
  const el = target as Pick<Element, "closest"> | null;
  return !!el?.closest?.(CONTROLS);
}

// Esc peels one layer: the place mode or draft, then the panel, then whatever the viewer does.
export function escapeStep(state: {
  showing: boolean;
  placing: boolean;
  draft: Draft | null;
}): EscapeStep {
  if (!state.showing) return "pass";
  return state.placing || state.draft ? "cancel" : "close";
}
