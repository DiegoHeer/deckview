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
