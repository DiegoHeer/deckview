import { normaliseEmail } from "./email";
import type { ShareView } from "./share-change";

// The quiet line under the add-teammate field, or null for none.
export function searchHint(
  view: ShareView,
  query: string,
  matchCount: number,
): string | null {
  if (!query.trim()) {
    const everyone = view.candidates.length === 0 && view.shares.length > 0;
    return everyone ? "Everyone has access" : null;
  }
  if (matchCount > 0 || normaliseEmail(query)) return null;
  if (hasAccessMatch(view, query)) return null;
  return view.canInvite
    ? "No one found. Type a full email to invite."
    : "No one found.";
}

export function listHint(view: ShareView): string | null {
  return view.shares.length === 0 ? "Not shared with anyone yet" : null;
}

function hasAccessMatch(view: ShareView, query: string): boolean {
  const q = query.trim().toLowerCase();
  return [view.owner, ...view.shares].some((p) =>
    `${p.name} ${p.email}`.toLowerCase().includes(q),
  );
}
