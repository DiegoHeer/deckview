// Image entry point (CMD): bundled to launcher.js next to server.js and mailer.js.
import { join } from "node:path";
import { readSmtpEnv } from "@/lib/mail/config";
import { launch } from "./launcher";

const app = launch({
  serverPath: join(__dirname, "server.js"),
  mailerPath: readSmtpEnv() ? join(__dirname, "mailer.js") : undefined,
});

const shutdown = (signal: NodeJS.Signals) =>
  void app.stop(signal).then((code) => process.exit(code));
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
void app.exited.then((code) => process.exit(code));
