"use server";

import { revalidatePath } from "next/cache";
import {
  markSeen,
  slideTimes,
  versionSlideCount,
  versionsInScope,
} from "@/db/analytics";
import { getDb } from "@/db/client";
import { deckAccess } from "@/db/decks";
import { canSeeAnalytics } from "@/lib/analytics-format";
import { requireUser } from "@/lib/session";

export type SlideTimesView = {
  versions: { number: number; visits: number; current: boolean }[];
  version: number;
  slides: { key: string; index: number | null; ms: number }[];
  count: number | null;
};

// Null when the caller may not see this deck's analytics.
export async function loadSlideTimes(
  deckId: string,
  scope: { person?: string; visitId?: string },
  version?: number,
): Promise<SlideTimesView | null> {
  const user = await requireUser();
  const db = getDb();
  const id = String(deckId);
  if (!canSeeAnalytics(deckAccess(db, id, user.id))) return null;
  const full = {
    deckId: id,
    person: typeof scope?.person === "string" ? scope.person : undefined,
    visitId: typeof scope?.visitId === "string" ? scope.visitId : undefined,
  };
  const versions = versionsInScope(db, full);
  const shown =
    versions.find((v) => v.number === Number(version))?.number ??
    versions[0]?.number;
  if (shown === undefined)
    return { versions, version: 0, slides: [], count: null };
  return {
    versions,
    version: shown,
    slides: slideTimes(db, full, shown),
    count: versionSlideCount(db, id, shown),
  };
}

// Runs once the page is open, not during its render: a prefetch must not
// clear the chips, and the workspace must drop its cached "new views".
export async function markSeenAction(deckId: string): Promise<void> {
  const user = await requireUser();
  const db = getDb();
  const id = String(deckId);
  if (!canSeeAnalytics(deckAccess(db, id, user.id))) return;
  markSeen(db, user.id, id);
  revalidatePath("/");
}
