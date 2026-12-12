import type { Instrumentation } from "next";
import { logger } from "./log";

type Args = Parameters<Instrumentation.onRequestError>;

const log = logger("request");

// The digest is the code the error page shows, so a user report finds this line.
// Headers and the query string are left out: they can hold cookies and OIDC codes.
export function logRequestError(
  error: Args[0],
  request: Args[1],
  context: Args[2],
): void {
  log.error(
    {
      err: error,
      digest: digestOf(error),
      method: request.method,
      path: request.path.split("?")[0],
      route: context.routePath,
      routeType: context.routeType,
    },
    "Request failed",
  );
}

function digestOf(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  if (!("digest" in error)) return undefined;
  return String(error.digest);
}
