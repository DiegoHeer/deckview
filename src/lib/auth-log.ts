import type { BetterAuthOptions } from "better-auth";
import { logger } from "./log";

const log = logger("auth");

// Better Auth's own messages go through LOG_LEVEL and LOG_FORMAT like the rest.
export const authLogger = {
  level: "debug",
  log: (level, message, ...args) => log[level](detailsOf(args), message),
} satisfies NonNullable<BetterAuthOptions["logger"]>;

function detailsOf(args: unknown[]): object {
  const err = args.find((arg) => arg instanceof Error);
  const rest = args.filter((arg) => arg !== err);
  return {
    ...(err && { err }),
    ...(rest.length > 0 && { details: rest }),
  };
}

const CALLBACK = "/api/auth/callback/";

// A failed sign-in comes back as a redirect with ?error=<code>. Better Auth logs
// only some of them, and "not invited" is not one of those.
export function logSignInFailure(request: Request, response: Response): void {
  const { pathname } = new URL(request.url);
  // A POST callback only forwards to the GET callback, which then logs.
  if (request.method !== "GET" || !pathname.startsWith(CALLBACK)) return;
  const location = response.headers.get("location");
  if (!location) return;
  const params = new URL(location, request.url).searchParams;
  const error = params.get("error");
  if (!error) return;
  log.warn(
    {
      error,
      description: params.get("error_description") ?? undefined,
      provider: pathname.slice(CALLBACK.length),
    },
    "Sign-in failed",
  );
}
