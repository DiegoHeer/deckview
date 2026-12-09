import { cookies } from "next/headers";
import { getDb } from "@/db/client";
import { findLinkByName } from "@/db/links";
import { readAuthEnv } from "@/lib/env";
import { GATE_COOKIE } from "@/lib/link-gate";
import { clientIp, recordLinkMiss } from "@/lib/link-limit";
import { notifyLinkOpened } from "@/lib/mail";
import {
  VISIT_COOKIE,
  VISITOR_COOKIE,
  visitCookieOptions,
  visitorCookieOptions,
} from "@/lib/visit-cookies";
import { beginVisit } from "@/lib/visit-start";

export const runtime = "nodejs";

// The public viewer calls this once per page open. A page cannot set
// cookies, so the visit starts here.
export async function POST(
  request: Request,
  context: RouteContext<"/s/[name]/visit">,
): Promise<Response> {
  const { name } = await context.params;
  const jar = await cookies();
  const { secret, appUrl } = readAuthEnv();
  const db = getDb();
  const result = beginVisit(
    db,
    secret,
    name,
    {
      gate: jar.get(GATE_COOKIE)?.value,
      visitor: jar.get(VISITOR_COOKIE)?.value,
      visit: jar.get(VISIT_COOKIE)?.value,
    },
    request.headers.get("user-agent"),
  );
  if (!result.ok) {
    if (!findLinkByName(db, name)) recordLinkMiss(clientIp(request.headers));
    return Response.json({}, { status: 404 });
  }

  jar.set(VISITOR_COOKIE, result.visitorId, visitorCookieOptions(appUrl));
  jar.set(
    VISIT_COOKIE,
    result.visitId,
    visitCookieOptions(appUrl, result.linkName),
  );
  if (result.notify) notifyLinkOpened(result.notify);
  return Response.json({ visit: result.visitId });
}
