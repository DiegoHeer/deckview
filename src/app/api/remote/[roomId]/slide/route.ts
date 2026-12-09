import { noContent, notFound, readJson } from "@/lib/remote/http";
import { reportSlide, roomDeck } from "@/lib/remote/hub";
import { parseSlideBody } from "@/lib/remote/requests";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: RouteContext<"/api/remote/[roomId]/slide">,
): Promise<Response> {
  const { roomId } = await context.params;
  const body = parseSlideBody(await readJson(request));
  if (!body || !roomDeck(roomId, body.key)) return notFound();
  const { notes, ...slide } = body.slide;
  reportSlide(roomId, body.key, { ...slide, notes: notes ?? null });
  return noContent();
}
