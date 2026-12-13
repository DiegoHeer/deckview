import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/db/client";
import { readAuthEnv } from "@/lib/env";
import { requireUser } from "@/lib/session";
import { slideParam } from "@/lib/slide-param";
import { loadViewer } from "./load";
import { Viewer } from "./viewer";

// Once per request: the title and the page read the same viewer data.
const load = cache(async (deckId: string, v?: string, comment?: string) => {
  const user = await requireUser();
  return loadViewer(
    getDb(),
    readAuthEnv().secret,
    deckId,
    user.id,
    v,
    undefined,
    comment,
  );
});

async function viewerData({
  params,
  searchParams,
}: PageProps<"/decks/[deckId]">) {
  const { deckId } = await params;
  const { v, comment } = await searchParams;
  return load(
    deckId,
    typeof v === "string" ? v : undefined,
    typeof comment === "string" ? comment : undefined,
  );
}

export async function generateMetadata(
  props: PageProps<"/decks/[deckId]">,
): Promise<Metadata> {
  const data = await viewerData(props);
  return { title: data?.title ?? "Page not found" };
}

export default async function ViewerPage(props: PageProps<"/decks/[deckId]">) {
  const data = await viewerData(props);
  if (!data) notFound();
  const { slide } = await props.searchParams;
  return <Viewer data={data} startSlide={slideParam(slide)} />;
}
