// Shared by server and browser code: no Node imports here.
import { PICTURE_ENDINGS } from "./pictures";

// `photos` comes last: kindFromName("a.zip") must stay "zip".
export const DECK_KINDS = ["html", "zip", "pptx", "pdf", "photos"] as const;
export type DeckKind = (typeof DECK_KINDS)[number];

export type Show = "site" | "pdf" | "images";

type Format = {
  // Without the dot; the first is the one named in copy.
  endings: readonly string[];
  // A new version must be in the same group as its deck.
  group: "web" | "slides";
  show: Show;
};

export const FORMATS: Record<DeckKind, Format> = {
  html: { endings: ["html", "htm"], group: "web", show: "site" },
  zip: { endings: ["zip"], group: "web", show: "site" },
  pptx: { endings: ["pptx"], group: "slides", show: "pdf" },
  pdf: { endings: ["pdf"], group: "slides", show: "pdf" },
  // A .zip upload becomes `photos` by its content (see zipKind).
  photos: { endings: ["zip"], group: "slides", show: "images" },
};

export function kindFromName(name: string): DeckKind | null {
  const dot = name.lastIndexOf(".");
  if (dot === -1) return null;
  const ending = name.slice(dot + 1).toLowerCase();
  return DECK_KINDS.find((k) => FORMATS[k].endings.includes(ending)) ?? null;
}

// office2pdf cannot read the old binary format, so it gets its own message.
export function isOldPowerPoint(name: string): boolean {
  return /\.ppt$/i.test(name);
}

export function sameGroup(kind: DeckKind): DeckKind[] {
  return DECK_KINDS.filter((k) => FORMATS[k].group === FORMATS[kind].group);
}

export function canAddVersion(deckKind: DeckKind, fileKind: DeckKind): boolean {
  return FORMATS[deckKind].group === FORMATS[fileKind].group;
}

export function originalFileName(kind: DeckKind): string {
  return `original.${FORMATS[kind].endings[0]}`;
}

export function typesText(kinds: readonly DeckKind[] = DECK_KINDS): string {
  const names = [...new Set(kinds.map((k) => `.${FORMATS[k].endings[0]}`))];
  const last = names.pop();
  return names.length ? `${names.join(", ")} or ${last}` : `${last}`;
}

export const ACCEPT = [
  ...new Set([
    ...DECK_KINDS.flatMap((k) => FORMATS[k].endings),
    ...PICTURE_ENDINGS,
  ]),
]
  .map((e) => `.${e}`)
  .join(",");

export const UNSUPPORTED_TEXT = `Only ${typesText()} files`;
