import { noContent, notFound, readJson } from "@/lib/remote/http";
import { endRoom } from "@/lib/remote/hub";
import { parseKeyBody } from "@/lib/remote/requests";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: RouteContext<"/api/remote/[roomId]/end">,
): Promise<Response> {
  const { roomId } = await context.params;
  const body = parseKeyBody(await readJson(request));
  if (!body || !endRoom(roomId, body.key)) return notFound();
  return noContent();
}
