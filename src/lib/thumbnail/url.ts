export function thumbnailUrl(
  deckId: string,
  version: number,
  stamp?: number,
): string {
  const path = `/api/decks/${encodeURIComponent(deckId)}/versions/${version}/thumbnail`;
  return stamp === undefined ? path : `${path}?v=${stamp}`;
}
