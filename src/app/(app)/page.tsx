import type { Metadata } from "next";
import { getDb } from "@/db/client";
import { listWorkspace } from "@/db/decks";
import { requireUser } from "@/lib/session";
import { Workspace } from "./workspace";

export const metadata: Metadata = { title: "Decks" };

export default async function HomePage() {
  const user = await requireUser();
  const { mine, sharedWithMe } = listWorkspace(getDb(), user.id);
  return (
    <main className="relative flex flex-1 flex-col gap-4 px-[max(16px,3vw)] pt-5 pb-10">
      <h1 className="text-2xl font-semibold tracking-tight">Your decks</h1>
      <Workspace mine={mine} shared={sharedWithMe} />
    </main>
  );
}
