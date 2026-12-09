import { getDb } from "@/db/client";
import { noContent, notFound, readJson } from "@/lib/remote/http";
import { reportSlide, roomDeck } from "@/lib/remote/hub";
import { noteForPage, pptxNotesFor } from "@/lib/remote/pptx-notes";
import { parseSlideBody, type SlideBody } from "@/lib/remote/requests";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: RouteContext<"/api/remote/[roomId]/slide">,
): Promise<Response> {
  const { roomId } = await context.params;
  const body = parseSlideBody(await readJson(request));
  const deckId = body && roomDeck(roomId, body.key);
  if (!body || !deckId) return notFound();
  const { notes: _sent, ...slide } = body.slide;
  reportSlide(roomId, body.key, {
    ...slide,
    notes: notesFor(deckId, body.slide),
  });
  return noContent();
}

// A PowerPoint deck's notes come from its kept original; the screen cannot
// see them. Other decks send their own (reveal.js) or none.
function notesFor(deckId: string, slide: SlideBody): string | null {
  const pptx = pptxNotesFor(getDb(), deckId, slide.version);
  if (pptx) return noteForPage(pptx, slide.index ?? 0, slide.count);
  return slide.notes ?? null;
}
