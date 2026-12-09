import type { Metadata } from "next";
import { getDb } from "@/db/client";
import { deckAccess, getDeck } from "@/db/decks";
import { claimPairCode } from "@/lib/remote/hub";
import { requireUser } from "@/lib/session";
import { PhoneRemote } from "./phone-remote";

export const metadata: Metadata = {
  title: "Remote",
  robots: { index: false, follow: false },
};

export default async function RemotePage({
  params,
}: PageProps<"/remote/[code]">) {
  const user = await requireUser();
  const { code } = await params;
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
