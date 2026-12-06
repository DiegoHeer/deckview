import { getDb } from "@/db/client";
import { downloadVersion } from "@/lib/deck-download";
import { getSessionUser } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: RouteContext<"/api/decks/[deckId]/versions/[number]/download">,
): Promise<Response> {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const { deckId, number } = await context.params;
  return downloadVersion(getDb(), user.id, deckId, number);
}
