import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { deckAccess, getDeck } from "@/db/decks";
import { claimPairCode } from "@/lib/remote/hub";
import { getSessionUser } from "@/lib/session";
import { PhoneRemote } from "./phone-remote";

export const metadata: Metadata = {
  title: "Remote",
  robots: { index: false, follow: false },
};

export default async function RemotePage({
  params,
}: PageProps<"/remote/[code]">) {
  const { code } = await params;
  // A stale session cookie gets past the proxy: keep the code across sign-in.
  const user = await getSessionUser();
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(`/remote/${code}`)}`);
  const db = getDb();
  const claim = claimPairCode(
    code,
    user.id,
    (deckId) => deckAccess(db, deckId, user.id) !== null,
  );
  const deck = claim && getDeck(db, claim.deckId);
  if (!claim || !deck) return <CodeUsed />;
  return (
    <PhoneRemote
      roomId={claim.roomId}
      phoneKey={claim.phoneKey}
      title={deck.title}
    />
  );
}

function CodeUsed() {
  return (
    <main className="m-auto flex max-w-sm flex-col gap-2 p-6 text-center">
      <h1 className="text-lg font-semibold">
        This code is used or has expired
      </h1>
      <p className="text-mu">On the screen, press Remote to get a new code.</p>
    </main>
  );
}
