// Shared by server and browser code: no Node imports here.
export type DeckKind = "html" | "zip" | "pptx";

const KIND_BY_EXTENSION: Record<string, DeckKind> = {
  html: "html",
  htm: "html",
  zip: "zip",
  pptx: "pptx",
};

const MAX_TITLE = 120;

export function kindFromName(name: string): DeckKind | null {
  const dot = name.lastIndexOf(".");
  if (dot === -1) return null;
  return KIND_BY_EXTENSION[name.slice(dot + 1).toLowerCase()] ?? null;
}

export function titleFromName(name: string): string {
  const dot = name.lastIndexOf(".");
  const base = (dot === -1 ? name : name.slice(0, dot)).trim();
  return base.slice(0, MAX_TITLE).trim() || "Untitled deck";
}

export function canAddVersion(deckKind: DeckKind, fileKind: DeckKind): boolean {
  return (deckKind === "pptx") === (fileKind === "pptx");
}
