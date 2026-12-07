// Shared by server and browser code: no Node imports here.
export const MAX_TITLE = 120;

export function titleFromName(name: string): string {
  const dot = name.lastIndexOf(".");
  const base = (dot === -1 ? name : name.slice(0, dot)).trim();
  return cutTitle(base).trim() || "Untitled deck";
}

function cutTitle(text: string): string {
  const cut = text.slice(0, MAX_TITLE);
  // Do not leave half of an emoji (a lone high surrogate) at the end.
  return /[\uD800-\uDBFF]$/.test(cut) ? cut.slice(0, -1) : cut;
}
