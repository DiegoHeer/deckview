// Mail worker: its own process, started by the launcher only when SMTP is set.
import { setTimeout as sleep } from "node:timers/promises";
import { createTransport } from "nodemailer";
import { closeDb, getDb } from "@/db/client";
import { purgeOutbox } from "@/db/outbox";
import { logger } from "@/lib/log";
import { readSmtpEnv, type SmtpConfig } from "@/lib/mail/config";
import { deliverDue, isMissingTable, type Transport } from "./worker";

const log = logger("mailer");
const POLL_MS = 5_000;
const KEEP_MS = 30 * 24 * 60 * 60 * 1000;
// Under the launcher's 4 s kill timer, so a send in progress can finish.
const STOP_WAIT_MS = 3_000;

function smtpTransport(config: SmtpConfig): Transport {
  const mailer = createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: config.user
      ? { user: config.user, pass: config.password }
      : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 30_000,
  });
  return {
    async send(email) {
      await mailer.sendMail(email);
    },
  };
}

async function tick(transport: Transport, from: string): Promise<void> {
  try {
    const db = getDb();
    const now = new Date();
    await deliverDue(db, transport, from, now);
    purgeOutbox(db, new Date(now.getTime() - KEEP_MS));
  } catch (e) {
    if (isMissingTable(e)) {
      log.info("Waiting for the database migrations");
    } else {
      log.error({ err: e }, "Mail worker tick failed");
    }
  }
}

function main(): void {
  const config = readSmtpEnv();
  if (!config) {
    log.info("SMTP is not configured, nothing to do");
    return;
  }
  const transport = smtpTransport(config);
  let timer: NodeJS.Timeout | undefined;
  let stopping = false;
  let current: Promise<void> = Promise.resolve();

  const loop = () => {
    current = tick(transport, config.from).then(() => {
      if (!stopping) timer = setTimeout(loop, POLL_MS);
    });
  };
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    clearTimeout(timer);
    await Promise.race([current, sleep(STOP_WAIT_MS)]);
    closeDb();
    process.exit(0);
  };
  process.on("SIGTERM", () => void stop());
  process.on("SIGINT", () => void stop());
  log.info(`Sending through ${config.host}:${config.port}`);
  loop();
}

main();
