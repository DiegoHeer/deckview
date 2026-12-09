import { noContent, notFound, readJson } from "@/lib/remote/http";
import { sendNav } from "@/lib/remote/hub";
import { parseNavBody } from "@/lib/remote/requests";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: RouteContext<"/api/remote/[roomId]/nav">,
): Promise<Response> {
  const { roomId } = await context.params;
  const body = parseNavBody(await readJson(request));
  if (!body || !sendNav(roomId, body.key, body.dir)) return notFound();
  return noContent();
}
