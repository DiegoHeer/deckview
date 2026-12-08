// Test child: ignores SIGTERM, so only SIGKILL stops it.
import { appendFileSync } from "node:fs";

if (process.env.LAUNCH_LOG) {
  appendFileSync(process.env.LAUNCH_LOG, `hang ${process.pid}\n`);
}
setInterval(() => {}, 1000);
process.on("SIGTERM", () => {});
