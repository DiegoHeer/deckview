export type NavDir = "next" | "prev" | "start" | "end";

const DIRS: readonly unknown[] = ["next", "prev", "start", "end"];

export function isNavDir(value: unknown): value is NavDir {
  return DIRS.includes(value);
}
