// postMessage protocol between the viewer page and the nav script in a deck.

import type { NavDir } from "@/lib/nav-dir";

export type ParentMessage =
  | { type: "dv:nav"; dir: NavDir }
  // Turns to a slide the deck reported before, e.g. the slide of a comment.
  | { type: "dv:goto"; key: string; index?: number }
  | { type: "dv:capture" };

// Kept apart from DeckMessage: the viewer treats an unknown deck message as a tap.
export type CaptureReply =
  | { type: "dv:capture"; blob: Blob }
  | { type: "dv:capture-failed" };

export function isCaptureReply(data: unknown): data is CaptureReply {
  if (typeof data !== "object" || data === null) return false;
  const m = data as Record<string, unknown>;
  if (m.type === "dv:capture") return m.blob instanceof Blob;
  return m.type === "dv:capture-failed";
}

export type DeckMessage =
  | {
      type: "dv:slide";
      key: string;
      index?: number;
      count?: number;
      // Speaker notes as plain text, from reveal.js.
      notes?: string;
    }
  | { type: "dv:key"; key: "f" | "r" | "c" | "Escape" }
  | { type: "dv:move" }
  | { type: "dv:tap" };

export const MAX_NOTES = 5_000;

const isNotes = (value: unknown) =>
  value === undefined ||
  (typeof value === "string" && value.length <= MAX_NOTES);

const isCount = (value: unknown) =>
  value === undefined || (Number.isInteger(value) && (value as number) >= 0);

export function isDeckMessage(data: unknown): data is DeckMessage {
  if (typeof data !== "object" || data === null) return false;
  const m = data as Record<string, unknown>;
  switch (m.type) {
    case "dv:slide":
      return (
        typeof m.key === "string" &&
        isCount(m.index) &&
        isCount(m.count) &&
        isNotes(m.notes)
      );
    case "dv:key":
      return (
        m.key === "f" || m.key === "r" || m.key === "c" || m.key === "Escape"
      );
    case "dv:move":
    case "dv:tap":
      return true;
    default:
      return false;
  }
}
