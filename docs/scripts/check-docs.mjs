// Checks facts about the built docs pages that the build itself does not.
import { fileURLToPath } from "node:url";
import { readPage } from "./check-lib.mjs";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const landing = readPage(dist, "index.html");

const checks = [
  [
    "logo reads theme variables",
    () => landing.includes("var(--lg1, #52525b)") && landing.includes("var(--lf2, #60a5fa)"),
  ],
];

let failed = 0;
for (const [name, run, listsOffenders] of checks) {
  const result = run();
  const ok = listsOffenders ? result.length === 0 : result === true;
  if (ok) continue;
  failed++;
  console.error(`✗ ${name}${listsOffenders ? `: ${result.join(", ")}` : ""}`);
}
if (failed) process.exit(1);
console.log(`docs: ${checks.length} checks passed`);
