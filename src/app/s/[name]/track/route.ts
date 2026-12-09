import { getDb } from "@/db/client";
import { parseTrack, recordTrack } from "@/lib/track";

export const runtime = "nodejs";

const MAX_BODY = 2048;

// sendBeacon target. Always 204: the visitor never sees a tracking error.
export async function POST(
  request: Request,
  context: RouteContext<"/s/[name]/track">,
): Promise<Response> {
  const { name } = await context.params;
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY) return new Response(null, { status: 204 });
  try {
    const body = await request.text();
    const event = body.length <= MAX_BODY ? parseTrack(JSON.parse(body)) : null;
    if (event) recordTrack(getDb(), name, event);
  } catch {
    // Bad JSON or a failed write: drop the report.
  }
  return new Response(null, { status: 204 });
}
