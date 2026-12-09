import { getDb } from "@/db/client";
import { deckAccess } from "@/db/decks";
import { notFound, openRoom, readJson, unauthorized } from "@/lib/remote/http";
import { parseRoomBody } from "@/lib/remote/requests";
import { getSessionUser } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const body = parseRoomBody(await readJson(request));
  if (!body || !deckAccess(getDb(), body.deckId, user.id)) return notFound();
  return openRoom(body.deckId, { userId: user.id }, request.headers);
}
