type Slide = { key: string; index?: number };
type Spot = { x: number; y: number };

export type Draft = Spot & { slideKey: string; slideIndex: number | null };
export type EscapeStep = "cancel" | "close" | "pass";

export function draftAt(slide: Slide, spot: Spot): Draft {
  return { ...spot, slideKey: slide.key, slideIndex: slide.index ?? null };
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
