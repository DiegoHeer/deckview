import { getDb } from "@/db/client";
import { getSessionUser } from "@/lib/session";
import {
  deleteThumbnail,
  getThumbnail,
  invalidImage,
  isDeclaredTooLarge,
  postThumbnail,
} from "@/lib/thumbnail/http";

export const runtime = "nodejs";

type Context = RouteContext<"/api/decks/[deckId]/versions/[number]/thumbnail">;

async function signedInUser(): Promise<{ id: string } | Response> {
  const user = await getSessionUser();
  if (user) return user;
  return Response.json({ error: "unauthorized" }, { status: 401 });
}

export async function GET(_request: Request, context: Context) {
  const user = await signedInUser();
  if (user instanceof Response) return user;
  const { deckId, number } = await context.params;
  return getThumbnail(getDb(), user.id, deckId, number);
}

export async function POST(request: Request, context: Context) {
  const user = await signedInUser();
  if (user instanceof Response) return user;
  if (isDeclaredTooLarge(request.headers.get("content-length")))
    return invalidImage();
  const { deckId, number } = await context.params;
  const bytes = new Uint8Array(await request.arrayBuffer());
  return postThumbnail(getDb(), user.id, deckId, number, bytes);
}

export async function DELETE(_request: Request, context: Context) {
  const user = await signedInUser();
  if (user instanceof Response) return user;
  const { deckId, number } = await context.params;
  return deleteThumbnail(getDb(), user.id, deckId, number);
}
