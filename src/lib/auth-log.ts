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
  // Logging must never break a sign-in, so a URL that does not parse is skipped.
  if (!location || !URL.canParse(location, request.url)) return;
  const params = new URL(location, request.url).searchParams;
  const error = params.get("error");
  if (!error) return;
  log.warn(
    {
      error: capped(error),
      description: capped(params.get("error_description")),
      provider: pathname.slice(CALLBACK.length),
    },
    "Sign-in failed",
  );
}

// Anyone can put text in the callback URL.
const MAX_TEXT = 200;

function capped(text: string | null): string | undefined {
  return text?.slice(0, MAX_TEXT) ?? undefined;
}
