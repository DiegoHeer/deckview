"use client";

import { useEffect, useState } from "react";

const COPIED_MS = 2000;

// The button shows the feedback itself: a toast is hard to see behind the
// dialog's backdrop.
export function useCopy(promptMessage: string) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // No clipboard API over plain http: let the owner copy it by hand.
      prompt(promptMessage, text);
    }
  };

  return { copied, copy };
}
