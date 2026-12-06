import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { readAuthEnv } from "@/lib/env";
import { requireUser } from "@/lib/session";
import { loadViewer } from "./load";
import { Viewer } from "./viewer";

export const metadata: Metadata = { title: "DeckView" };

export default async function ViewerPage({
  params,
  searchParams,
}: PageProps<"/decks/[deckId]">) {
  const user = await requireUser();
  const { deckId } = await params;
  const { v } = await searchParams;
  const data = loadViewer(
    getDb(),
    readAuthEnv().secret,
    deckId,
    user.id,
    typeof v === "string" ? v : undefined,
  );
  if (!data) notFound();
  return <Viewer data={data} />;
}
