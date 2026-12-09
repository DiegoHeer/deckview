import { isNavDir } from "@/lib/nav-dir";

export type ViewerKeyAction =
  | "next"
  | "prev"
  | "start"
  | "end"
  | "fullscreen"
  | "remote"
  | "comments"
  | "escape";

const ACTIONS: Record<string, ViewerKeyAction> = {
  ArrowRight: "next",
  PageDown: "next",
  " ": "next",
  ArrowLeft: "prev",
  PageUp: "prev",
  Home: "start",
  End: "end",
  f: "fullscreen",
  F: "fullscreen",
  r: "remote",
  R: "remote",
  c: "comments",
  C: "comments",
  Escape: "escape",
};

const FORM_FIELDS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

// Arrow, Home and End keys on a tab list move between its tabs, not between slides.
export function viewerKeyAction(
  key: string,
  targetTag: string,
  inTabList = false,
): ViewerKeyAction | null {
  if (FORM_FIELDS.has(targetTag)) return null;
  const action = ACTIONS[key] ?? null;
  if (inTabList && isNavDir(action)) return null;
  return action;
}
