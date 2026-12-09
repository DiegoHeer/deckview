import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import {
  deckSummary,
  getSeenAt,
  listPeople,
  markSeen,
  recentVisitTimes,
} from "@/db/analytics";
import { getDb } from "@/db/client";
import { deckAccess, getDeck } from "@/db/decks";
import { canSeeAnalytics } from "@/lib/analytics-format";
import { requireUser } from "@/lib/session";
import { AnalyticsView } from "./analytics-view";

const CHART_DAYS = 14;

// Null unless the user may see this deck's analytics: owner or upload access.
const allowedDeck = cache(async (deckId: string) => {
  const user = await requireUser();
  const db = getDb();
  if (!canSeeAnalytics(deckAccess(db, deckId, user.id))) return null;
  const deck = getDeck(db, deckId);
  return deck ? { deck, userId: user.id } : null;
});

export async function generateMetadata({
  params,
}: PageProps<"/decks/[deckId]/analytics">): Promise<Metadata> {
  const found = await allowedDeck((await params).deckId);
  return {
    title: found ? `${found.deck.title} · Analytics` : "Page not found",
  };
}

export default async function AnalyticsPage({
  params,
}: PageProps<"/decks/[deckId]/analytics">) {
  const found = await allowedDeck((await params).deckId);
  if (!found) notFound();
  const { deck, userId } = found;
  const db = getDb();
  // Read the old mark first: it decides which rows are "new" this time.
  const seenAt = getSeenAt(db, userId, deck.id);
  markSeen(db, userId, deck.id);
  // One extra day: the chart's oldest local day may start before UTC's.
  const since = new Date(Date.now() - (CHART_DAYS + 1) * 86_400_000);

  return (
    <main className="mx-auto flex w-full max-w-[900px] flex-col gap-4 px-[max(16px,3vw)] py-5">
      <div className="flex flex-col gap-1">
        <Link href="/" className="text-[13px] text-mu hover:text-ink">
          ← Decks
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">
          {deck.title} · Analytics
        </h1>
      </div>
      <AnalyticsView
        deckId={deck.id}
        summary={deckSummary(db, deck.id)}
        times={recentVisitTimes(db, deck.id, since)}
        people={listPeople(db, deck.id, seenAt)}
        days={CHART_DAYS}
      />
    </main>
  );
}
