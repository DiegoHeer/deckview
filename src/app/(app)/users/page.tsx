import type { Metadata } from "next";
import { getDb } from "@/db/client";
import { listOrphanedDecks } from "@/db/decks";
import { listUsers } from "@/db/users";
import { readAuthEnv } from "@/lib/env";
import { requireAdmin } from "@/lib/session";
import { OrphanDecks } from "./orphan-decks";
import { UsersView } from "./users-view";

export const metadata: Metadata = { title: "Users" };

export default async function UsersPage() {
  const admin = await requireAdmin();
  const users = listUsers(getDb());
  return (
    <main className="mx-auto flex w-full max-w-[900px] flex-col gap-4 px-[max(16px,3vw)] py-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Users</h1>
        <p className="text-[13px] text-mu">
          Everyone signs in with SSO. Only invited users get in.
        </p>
      </div>
      <UsersView
        users={users}
        meId={admin.id}
        signInUrl={`${readAuthEnv().appUrl}/sign-in`}
      />
      <OrphanDecks decks={listOrphanedDecks(getDb())} users={users} />
    </main>
  );
}
