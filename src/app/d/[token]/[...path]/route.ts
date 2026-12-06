import { getDb } from "@/db/client";
import { serveDeckFile } from "@/lib/deck-serve/serve";
import { readAuthEnv } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The token is the only authorization here: no session, no cookies.
export async function GET(
  _request: Request,
  context: RouteContext<"/d/[token]/[...path]">,
): Promise<Response> {
  const { token, path } = await context.params;
  return serveDeckFile(getDb(), readAuthEnv().secret, token, path);
}
