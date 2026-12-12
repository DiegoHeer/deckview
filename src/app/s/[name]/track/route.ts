import { getDb } from "@/db/client";
import { logger } from "@/lib/log";
import { parseTrack, recordTrack, type TrackEvent } from "@/lib/track";

export const runtime = "nodejs";

const MAX_BODY = 2048;

const log = logger("share");

// sendBeacon target. Always 204: the visitor never sees a tracking error.
export async function POST(
  request: Request,
  context: RouteContext<"/s/[name]/track">,
): Promise<Response> {
  const { name } = await context.params;
  const event = await readEvent(request);
  if (event) record(name, event);
  return new Response(null, { status: 204 });
}

// A bad body is the visitor's problem, not ours: drop it without a log.
async function readEvent(request: Request): Promise<TrackEvent | null> {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY) return null;
  try {
    const body = await request.text();
    return body.length <= MAX_BODY ? parseTrack(JSON.parse(body)) : null;
  } catch {
    return null;
  }
}

function record(name: string, event: TrackEvent): void {
  try {
    recordTrack(getDb(), name, event);
  } catch (err) {
    // No link name: it is the secret part of a public link.
    log.error({ err }, "Could not record a link view");
  }
}
