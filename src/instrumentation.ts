import type { Instrumentation } from "next";
import type { Logger } from "pino";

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
      logIssuerCheck(readAuthEnv().issuer, log).catch((err) =>
        log.error({ err }, "Cannot check the OIDC provider"),
      );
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

async function logIssuerCheck(issuer: string, log: Logger): Promise<void> {
  const { checkIssuer, issuerMismatch, issuerProblemText } = await import(
    "./lib/oidc-check"
  );
  const check = await checkIssuer(issuer);
  if (!check.ok) {
    log.error(issuerProblemText(issuer, check));
  } else if (issuerMismatch(issuer, check.issuer)) {
    log.warn(
      `The OIDC provider calls itself ${check.issuer}, not ${issuer} (OIDC_ISSUER). Sign-in uses ${check.issuer}.`,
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
