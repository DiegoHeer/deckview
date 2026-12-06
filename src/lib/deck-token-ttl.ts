// Kept apart from deck-token.ts (node:crypto) so the viewer can import it.
export const DECK_TOKEN_TTL_SECONDS = 43_200;

// The viewer asks for fresh links half an hour before they expire.
export const DECK_LINK_REFRESH_MS = (DECK_TOKEN_TTL_SECONDS - 1800) * 1000;
