import { cookies } from "next/headers";
import { getDb } from "@/db/client";
import { currentVersion } from "@/db/decks";
import { findLinkByName, isLinkActive } from "@/db/links";
import { sendVersion } from "@/lib/deck-download";
import { readAuthEnv } from "@/lib/env";
import { GATE_COOKIE, gatePassed, isGated } from "@/lib/link-gate";
import { clientIp, recordLinkMiss } from "@/lib/link-limit";

export const runtime = "nodejs";

// Re-checks the link on every request: a revoke or a changed option stops
// downloads at once, also from a page opened earlier.
export async function GET(
  request: Request,
  context: RouteContext<"/s/[name]/download">,
): Promise<Response> {
  const { name } = await context.params;
  const number = new URL(request.url).searchParams.get("v") ?? "";
  const db = getDb();
  const link = findLinkByName(db, name);
  if (!link) recordLinkMiss(clientIp(request.headers));
  if (!link?.deckId || !isLinkActive(link) || !link.allowDownload) {
    return notFound();
  }

  const gate = (await cookies()).get(GATE_COOKIE)?.value;
  if (isGated(link) && !gatePassed(gate, link, readAuthEnv().secret)) {
    return notFound();
  }
  const current = currentVersion(db, link.deckId)?.number;
  if (String(current) !== number && !link.allowOldVersions) return notFound();
  return sendVersion(db, link.deckId, number);
}

function notFound(): Response {
  return Response.json({ error: "not_found" }, { status: 404 });
}
