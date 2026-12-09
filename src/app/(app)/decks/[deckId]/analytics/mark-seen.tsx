"use client";

import { useEffect } from "react";
import { markSeenAction } from "./actions";

export function MarkSeen({ deckId }: { deckId: string }) {
  useEffect(() => {
    markSeenAction(deckId);
  }, [deckId]);
  return null;
}
