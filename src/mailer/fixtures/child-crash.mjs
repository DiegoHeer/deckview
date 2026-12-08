// Test child: exits 1 at once.
import { appendFileSync } from "node:fs";

if (process.env.LAUNCH_LOG) {
  appendFileSync(process.env.LAUNCH_LOG, `crash ${process.pid}\n`);
}
process.exit(1);
