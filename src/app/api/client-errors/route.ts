import {
  isOverLimit,
  logReport,
  MAX_REPORT_BYTES,
  parseReport,
} from "@/lib/client-errors/receive";
import { getSessionUser } from "@/lib/session";

export const runtime = "nodejs";

// Always 204: a report that is dropped needs no answer the browser could act on.
export async function POST(request: Request): Promise<Response> {
  const user = await getSessionUser();
  const report = user && parseReport(await readJson(request));
  if (user && report && !isOverLimit(user.id)) logReport(report, user.id);
  return new Response(null, { status: 204 });
}

async function readJson(request: Request): Promise<unknown> {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_REPORT_BYTES) return null;
  try {
    const body = await request.text();
    return body.length <= MAX_REPORT_BYTES ? JSON.parse(body) : null;
  } catch {
    return null;
  }
}
