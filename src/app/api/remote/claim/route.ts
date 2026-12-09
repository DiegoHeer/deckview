import { getDb } from "@/db/client";
import { getDeck } from "@/db/decks";
import { notFound, readJson } from "@/lib/remote/http";
import { claimPairCode } from "@/lib/remote/hub";
import { parseClaimBody } from "@/lib/remote/requests";

export const runtime = "nodejs";

// A POST, not the page load: a link preview that fetches the pair URL must
// not use up the code.
export async function POST(request: Request): Promise<Response> {
  const body = parseClaimBody(await readJson(request));
  const claim = body && claimPairCode(body.code, body.key);
  const deck = claim && getDeck(getDb(), claim.deckId);
  if (!claim || !deck) return notFound();
  return Response.json({
    roomId: claim.roomId,
    phoneKey: claim.phoneKey,
    title: deck.title,
  });
}
