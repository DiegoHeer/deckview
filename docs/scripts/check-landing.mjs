// Checks facts about the built landing page (dist/index.html) that the build itself does not.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const BASE = "/deckview/";
const html = readFileSync(`${dist}index.html`, "utf8");

const exists = (path) => existsSync(dist + path);
const count = (text, regex) => (text.match(regex) ?? []).length;
const attrValues = (text, regex) => [...text.matchAll(regex)].map((m) => m[1]);

function cssText() {
  const inline = attrValues(html, /<style[^>]*>([\s\S]*?)<\/style>/g).join("\n");
  const assets = `${dist}_astro/`;
  const files = existsSync(assets) ? readdirSync(assets).filter((f) => f.endsWith(".css")) : [];
  return [inline, ...files.map((f) => readFileSync(assets + f, "utf8"))].join("\n");
}

function externalResources(text) {
  const isExternal = (url) => /^(https?:)?\/\//.test(url);
  const loadingLinks = (text.match(/<link\b[^>]*>/g) ?? []).filter(
    (tag) => !/rel="(canonical|alternate)"/.test(tag),
  );
  const loaded = [
    ...loadingLinks.flatMap((tag) => attrValues(tag, /\bhref="([^"]+)"/g)),
    ...attrValues(text, /<script\b[^>]*\bsrc="([^"]+)"/g),
    ...attrValues(text, /<img\b[^>]*\bsrc="([^"]+)"/g),
    ...attrValues(cssText(), /url\(\s*["']?([^"')]+)/g),
  ];
  return loaded.filter(isExternal);
}

function brokenInternal(text) {
  const hrefs = attrValues(text, /\bhref="([^"#?]+)[^"]*"/g).filter((h) => h.startsWith(BASE));
  return hrefs.filter((href) => {
    const path = href.slice(BASE.length);
    return !(exists(path) || exists(`${path.replace(/\/?$/, "/")}index.html`));
  });
}

const checks = [
  ["one <h1>", () => count(html, /<h1[\s>]/g) === 1],
  ["h1 is hero card 1", () => /<h1[^>]*>[^<]*Stop sending decks as attachments\./.test(html)],
  ["quickstart still built", () => exists("getting-started/quickstart/index.html")],
  ["no external resource loads", () => externalResources(html), true],
  ["internal links resolve", () => brokenInternal(html), true],
  ["reduced motion handled", () => cssText().includes("prefers-reduced-motion")],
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
console.log(`landing: ${checks.length} checks passed`);
