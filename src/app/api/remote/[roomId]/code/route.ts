import { readAuthEnv } from "@/lib/env";
import { noContent, notFound, readJson } from "@/lib/remote/http";
import { dropPairCodes, newPairCode } from "@/lib/remote/hub";
import { pairQr } from "@/lib/remote/pair-qr";
import { parseKeyBody } from "@/lib/remote/requests";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: RouteContext<"/api/remote/[roomId]/code">,
): Promise<Response> {
  const { roomId } = await context.params;
  const body = parseKeyBody(await readJson(request));
  const code = body && newPairCode(roomId, body.key);
  if (!code) return notFound();
  return Response.json(await pairQr(readAuthEnv().appUrl, code));
}

export async function DELETE(
  request: Request,
  context: RouteContext<"/api/remote/[roomId]/code">,
): Promise<Response> {
  const { roomId } = await context.params;
  const body = parseKeyBody(await readJson(request));
  if (!body || !dropPairCodes(roomId, body.key)) return notFound();
  return noContent();
}
