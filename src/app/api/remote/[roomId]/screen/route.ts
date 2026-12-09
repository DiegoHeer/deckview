import { keyParam } from "@/lib/remote/http";
import { attachScreen } from "@/lib/remote/hub";
import { sseResponse } from "@/lib/remote/sse";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: RouteContext<"/api/remote/[roomId]/screen">,
): Promise<Response> {
  const { roomId } = await context.params;
  const key = keyParam(request);
  return sseResponse(request.signal, (send) => attachScreen(roomId, key, send));
}
