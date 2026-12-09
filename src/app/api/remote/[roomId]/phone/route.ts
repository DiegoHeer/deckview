import { keyParam } from "@/lib/remote/http";
import { attachPhone } from "@/lib/remote/hub";
import { sseResponse } from "@/lib/remote/sse";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: RouteContext<"/api/remote/[roomId]/phone">,
): Promise<Response> {
  const { roomId } = await context.params;
  const key = keyParam(request);
  return sseResponse(request.signal, (send) => attachPhone(roomId, key, send));
}
