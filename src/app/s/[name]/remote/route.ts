import { cookies } from "next/headers";
import { getDb } from "@/db/client";
import { findLinkByName, isLinkActive } from "@/db/links";
import { readAuthEnv } from "@/lib/env";
import { GATE_COOKIE, gatePassed, gateStamp, isGated } from "@/lib/link-gate";
import { clientIp, recordLinkMiss } from "@/lib/link-limit";
import { notFound, openRoom } from "@/lib/remote/http";

export const runtime = "nodejs";

// Lives under the link: the gate cookie has path /s/<name>, and a miss counts
// toward the /s/ limit like any other unknown name.
export async function POST(
  request: Request,
  context: RouteContext<"/s/[name]/remote">,
): Promise<Response> {
  const { name } = await context.params;
  const link = findLinkByName(getDb(), name);
  if (!link) recordLinkMiss(clientIp(request.headers));
  if (!link?.deckId || !isLinkActive(link)) return notFound();

  const gate = (await cookies()).get(GATE_COOKIE)?.value;
  if (isGated(link) && !gatePassed(gate, link, readAuthEnv().secret)) {
    return notFound();
  }
  const grant = { linkId: link.id, gate: gateStamp(link) };
  return openRoom(link.deckId, grant, request.headers);
}
