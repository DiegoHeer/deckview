import {
  noContent,
  notFound,
  phoneMayDrive,
  readJson,
  unauthorized,
} from "@/lib/remote/http";
import { sendNav } from "@/lib/remote/hub";
import { parseNavBody } from "@/lib/remote/requests";
import { getSessionUser } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: RouteContext<"/api/remote/[roomId]/nav">,
): Promise<Response> {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const { roomId } = await context.params;
  const body = parseNavBody(await readJson(request));
  if (!body || !phoneMayDrive(roomId, body.key, user.id)) return notFound();
  sendNav(roomId, body.key, user.id, body.dir);
  return noContent();
}
