// Checks facts about the built docs pages that the build itself does not.
import { fileURLToPath } from "node:url";
import { attrValues, cssText, externalResources, readPage } from "./check-lib.mjs";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const landing = readPage(dist, "index.html");
const quickstart = readPage(dist, "getting-started/quickstart/index.html");

const inlineScripts = (html) => attrValues(html, /<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g);

const checks = [
  [
    "logo reads theme variables",
    () =>
      landing.includes("var(--lg1, #52525b)") &&
      landing.includes("var(--lf2, #60a5fa)") &&
      !/(fill|stop-color)="#(52525b|93c5fd|0b1a3f|1d4ed8|60a5fa)"/.test(landing),
  ],
  [
    "dark by default",
    () =>
      inlineScripts(quickstart).some((s) => s.includes("starlight-theme")) &&
      !inlineScripts(quickstart).some((s) => s.includes("prefers-color-scheme")),
  ],
  [
    "theme button",
    () => quickstart.includes("data-theme-toggle") && !quickstart.includes("<starlight-theme-select"),
  ],
  [
    "docs fonts",
    () => cssText(quickstart, dist).includes("Geist Variable") && cssText(quickstart, dist).includes("--sl-font:"),
  ],
  ["no external requests on docs", () => externalResources(quickstart, dist), true],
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
