// Test child: runs until SIGTERM, then exits 0.
import { appendFileSync } from "node:fs";

if (process.env.LAUNCH_LOG) {
  appendFileSync(process.env.LAUNCH_LOG, `ok ${process.pid}\n`);
}
const keepAlive = setInterval(() => {}, 1000);
process.on("SIGTERM", () => {
  clearInterval(keepAlive);
  process.exit(0);
});
