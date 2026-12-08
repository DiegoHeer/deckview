import { randomInt } from "node:crypto";
import { friendlyWords } from "friendlier-words";

const MIN = 3;
const MAX = 40;
const MAX_GENERATED = 20;
const WORD_TRIES = 10;
const DIGIT_TRIES = 200;

// Runs while the owner types, so a trailing hyphen must survive.
export function normaliseLinkName(input: string): string {
  return input
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "");
}

export function linkNameError(name: string): string | null {
  if (name.length < MIN || name.length > MAX) return "Use 3 to 40 characters.";
  if (!/^[a-z0-9-]+$/.test(name)) return "Use only a–z, 0–9 and hyphens.";
  if (name.startsWith("-") || name.endsWith("-")) {
    return "No hyphen at the start or end.";
  }
  if (name.includes("--")) return "Use single hyphens only.";
  return null;
}

export function generateLinkName(
  isTaken: (name: string) => boolean,
  words: () => string = () => friendlyWords(),
  digits: () => string = () => String(randomInt(100)).padStart(2, "0"),
): string {
  let base = "";
  for (let i = 0; i < WORD_TRIES; i++) {
    const name = words();
    if (name.length > MAX_GENERATED) {
      base ||= name;
      continue;
    }
    if (!isTaken(name)) return name;
    base = name;
  }
  for (let i = 0; i < DIGIT_TRIES; i++) {
    const name = `${base}-${digits()}`;
    if (!isTaken(name)) return name;
  }
  throw new Error("No free link name");
}
