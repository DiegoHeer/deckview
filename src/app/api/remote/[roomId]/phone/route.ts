import {
  keyParam,
  notFound,
  phoneMayDrive,
  unauthorized,
} from "@/lib/remote/http";
import { attachPhone } from "@/lib/remote/hub";
import { sseResponse } from "@/lib/remote/sse";
import { getSessionUser } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: RouteContext<"/api/remote/[roomId]/phone">,
): Promise<Response> {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const { roomId } = await context.params;
  const key = keyParam(request);
  if (!phoneMayDrive(roomId, key, user.id)) return notFound();
  return sseResponse(request.signal, (send) =>
    attachPhone(roomId, key, user.id, send),
  );
}
