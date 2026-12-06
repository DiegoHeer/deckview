import { handleUpload } from "@/lib/upload/http";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: RouteContext<"/api/decks/[deckId]/versions">,
): Promise<Response> {
  const { deckId } = await context.params;
  return handleUpload(request, deckId);
}
