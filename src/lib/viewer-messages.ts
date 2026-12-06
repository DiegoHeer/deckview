import type { DeckAccess, ViewerVersion } from "@/db/decks";
import type { DeckKind } from "@/lib/upload/file-kind";

export function deckSubtitle(
  kind: DeckKind,
  access: DeckAccess,
  ownerName: string | null,
): string {
  const whose = access === "owner" ? "yours" : `from ${ownerName ?? "someone"}`;
  return `${kind.toUpperCase()} · ${whose}`;
}

export function versionLabel(v: ViewerVersion, current: number): string {
  if (v.number === current) return "Current";
  return v.note ?? `Version ${v.number}`;
}

export function oldVersionText(shown: number, current: number): string {
  return `You are looking at v${shown}. Links still show v${current}.`;
}

export function restoredText(from: number, to: number): string {
  return `v${from} restored as v${to}`;
}
