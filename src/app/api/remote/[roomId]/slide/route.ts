import { getDb } from "@/db/client";
import { noContent, notFound, readJson } from "@/lib/remote/http";
import { endRoom, reportSlide, roomGrant } from "@/lib/remote/hub";
import { notesAccess } from "@/lib/remote/notes-access";
import { noteForPage, pptxNotesFor } from "@/lib/remote/pptx-notes";
import { parseSlideBody, type SlideBody } from "@/lib/remote/requests";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: RouteContext<"/api/remote/[roomId]/slide">,
): Promise<Response> {
  const { roomId } = await context.params;
  const body = parseSlideBody(await readJson(request));
  const room = body && roomGrant(roomId, body.key);
  if (!body || !room) return notFound();

  const access = notesAccess(
    getDb(),
    room.deckId,
    room.grant,
    body.slide.version,
  );
  if (access === "revoked") {
    endRoom(roomId, body.key);
    return notFound();
  }
  const { notes: _sent, ...slide } = body.slide;
  const notes =
    access === "allowed"
      ? notesFor(room.deckId, body.slide)
      : (body.slide.notes ?? null);
  reportSlide(roomId, body.key, { ...slide, notes });
  return noContent();
}

// A PowerPoint deck's notes come from its kept original; the screen cannot
// see them. Other decks send their own (reveal.js) or none.
function notesFor(deckId: string, slide: SlideBody): string | null {
  const pptx = pptxNotesFor(getDb(), deckId, slide.version);
  if (pptx) return noteForPage(pptx, slide.index ?? 0, slide.count);
  return slide.notes ?? null;
}
