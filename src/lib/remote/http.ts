import { getDb } from "@/db/client";
import { deckAccess } from "@/db/decks";
import { readAuthEnv } from "@/lib/env";
import { clientIp } from "@/lib/link-limit";
import { createRoom, phoneDeck } from "./hub";
import { pairQr } from "./pair-qr";

export async function openRoom(
  deckId: string,
  headers: Headers,
): Promise<Response> {
  const room = createRoom(deckId, clientIp(headers));
  if (!room) return Response.json({ error: "busy" }, { status: 429 });
  const qr = await pairQr(readAuthEnv().appUrl, room.pairCode);
  return Response.json({
    roomId: room.roomId,
    screenKey: room.screenKey,
    ...qr,
  });
}

// Remote bodies are a few hundred bytes; notes add at most 5,000 characters.
export const MAX_BODY_BYTES = 32_768;

export async function readJson(request: Request): Promise<unknown> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) return null;
  try {
    const text = await request.text();
    return text.length > MAX_BODY_BYTES ? null : JSON.parse(text);
  } catch {
    return null;
  }
}

export function keyParam(request: Request): string {
  return new URL(request.url).searchParams.get("key") ?? "";
}

// The phone's user may have lost access to the deck since pairing.
export function phoneMayDrive(
  roomId: string,
  phoneKey: string,
  userId: string,
): boolean {
  const deckId = phoneDeck(roomId, phoneKey, userId);
  return deckId !== null && deckAccess(getDb(), deckId, userId) !== null;
}

export function noContent(): Response {
  return new Response(null, { status: 204 });
}

export function notFound(): Response {
  return Response.json({ error: "not_found" }, { status: 404 });
}

export function unauthorized(): Response {
  return Response.json({ error: "unauthorized" }, { status: 401 });
}
