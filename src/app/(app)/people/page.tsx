import type { Metadata } from "next";
import { getDb } from "@/db/client";
import { listOrphanedDecks } from "@/db/decks";
import { listPeople } from "@/db/people";
import { readAuthEnv } from "@/lib/env";
import { requireAdmin } from "@/lib/session";
import { OrphanDecks } from "./orphan-decks";
import { PeopleView } from "./people-view";

export const metadata: Metadata = { title: "People" };

export default async function PeoplePage() {
  const admin = await requireAdmin();
  const people = listPeople(getDb());
  return (
    <main className="mx-auto flex w-full max-w-[900px] flex-col gap-4 px-[max(16px,3vw)] py-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">People</h1>
        <p className="text-[13px] text-mu">
          Everyone signs in with SSO. Only invited people get in.
        </p>
      </div>
      <PeopleView
        people={people}
        meId={admin.id}
        signInUrl={`${readAuthEnv().appUrl}/sign-in`}
      />
      <OrphanDecks decks={listOrphanedDecks(getDb())} people={people} />
    </main>
  );
}
