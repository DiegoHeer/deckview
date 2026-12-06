// Shared by server and browser code: no Node imports here.
export type DeckKind = "html" | "zip" | "pptx";

const KIND_BY_EXTENSION: Record<string, DeckKind> = {
  html: "html",
  htm: "html",
  zip: "zip",
  pptx: "pptx",
};

export const MAX_TITLE = 120;

export function kindFromName(name: string): DeckKind | null {
  const dot = name.lastIndexOf(".");
  if (dot === -1) return null;
  return KIND_BY_EXTENSION[name.slice(dot + 1).toLowerCase()] ?? null;
}

export function titleFromName(name: string): string {
  const dot = name.lastIndexOf(".");
  const base = (dot === -1 ? name : name.slice(0, dot)).trim();
  return cutTitle(base).trim() || "Untitled deck";
}

function cutTitle(text: string): string {
  const cut = text.slice(0, MAX_TITLE);
  // Do not leave half of an emoji (a lone high surrogate) at the end.
  return /[\uD800-\uDBFF]$/.test(cut) ? cut.slice(0, -1) : cut;
}

export function canAddVersion(deckKind: DeckKind, fileKind: DeckKind): boolean {
  return (deckKind === "pptx") === (fileKind === "pptx");
}
