import { readAuthEnv } from "@/lib/env";
import { clientIp } from "@/lib/link-limit";
import { createRoom } from "./hub";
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

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export function keyParam(request: Request): string {
  return new URL(request.url).searchParams.get("key") ?? "";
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
