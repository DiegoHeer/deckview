// Mail worker: its own process, started by the launcher only when SMTP is set.
import { createTransport } from "nodemailer";
import { closeDb, getDb } from "@/db/client";
import { purgeOutbox } from "@/db/outbox";
import { readSmtpEnv, type SmtpConfig } from "@/lib/mail/config";
import { deliverDue, isMissingTable, type Transport } from "./worker";

const POLL_MS = 5_000;
const KEEP_MS = 30 * 24 * 60 * 60 * 1000;

function smtpTransport(config: SmtpConfig): Transport {
  const mailer = createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: config.user
      ? { user: config.user, pass: config.password }
      : undefined,
  });
  return {
    async send(email) {
      await mailer.sendMail(email);
    },
  };
}

async function tick(transport: Transport, from: string): Promise<void> {
  const db = getDb();
  const now = new Date();
  try {
    await deliverDue(db, transport, from, now);
    purgeOutbox(db, new Date(now.getTime() - KEEP_MS));
  } catch (e) {
    if (isMissingTable(e)) {
      console.log("Mail worker: waiting for the database migrations");
    } else {
      console.error("Mail worker:", e);
    }
  }
}

function main(): void {
  const config = readSmtpEnv();
  if (!config) {
    console.log("Mail worker: SMTP is not configured, nothing to do");
    return;
  }
  const transport = smtpTransport(config);
  let timer: NodeJS.Timeout | undefined;
  let stopping = false;

  const loop = async () => {
    await tick(transport, config.from);
    if (!stopping) timer = setTimeout(loop, POLL_MS);
  };
  const stop = () => {
    stopping = true;
    clearTimeout(timer);
    closeDb();
    process.exit(0);
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
  console.log(`Mail worker: sending through ${config.host}:${config.port}`);
  void loop();
}

main();
