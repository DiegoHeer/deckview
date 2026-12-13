import type { Instrumentation } from "next";

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { getDb } = await import("./db/client");
  const { migrateDb } = await import("./db/migrate");
  const { missingAuthEnv, readAuthEnv } = await import("./lib/env");
  const { clearStaging } = await import("./lib/upload/store");
  const { fillThumbStamps } = await import("./lib/thumbnail/stamps");
  const { smtpEnvIssues } = await import("./lib/mail/config");
  const { startupInfo } = await import("./lib/startup-info");
  const { logger } = await import("./lib/log");
  const log = logger("startup");
  log.info(startupInfo(), "DeckView is starting");
  migrateDb(getDb());
  clearStaging();
  fillThumbStamps(getDb());
  const missing = missingAuthEnv();
  if (missing.length > 0) {
    log.error(
      `DeckView is not configured. Missing or invalid: ${missing.join(", ")}`,
    );
  } else {
    try {
      readAuthEnv();
    } catch (err) {
      log.error({ err }, "Cannot read or create the sign-in secret");
    }
  }
  const smtpIssues = smtpEnvIssues();
  if (smtpIssues.length > 0) {
    log.error(
      `Email is off. SMTP is not configured right. Missing or invalid: ${smtpIssues.join(", ")}`,
    );
  }
}

export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context,
) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { logRequestError } = await import("./lib/request-error");
  logRequestError(error, request, context);
};
