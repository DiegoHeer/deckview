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
  const hrefs = attrValues(text, /\bhref="([^"#?]+)[^"]*"/g).filter((h) => /^\/(?!\/)/.test(h));
  return hrefs.filter((href) => {
    if (!href.startsWith(BASE)) return true;
    const path = href.slice(BASE.length);
    return !(exists(path) || exists(`${path.replace(/\/?$/, "/")}index.html`));
  });
}

const INSTALL = [
  "curl -O https://raw.githubusercontent.com/DiegoHeer/deckview/main/docker-compose.yml",
  "# set APP_URL, OIDC_ISSUER and OIDC_CLIENT_ID in docker-compose.yml",
  `printf "AUTH_SECRET='%s'\\nOIDC_CLIENT_SECRET='%s'\\n" "$(openssl rand -hex 32)" 'your-client-secret' > .env`,
  "mkdir -p data && sudo chown 1000:1000 data",
  "docker compose up -d",
].join("\n");

const entities = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", "#x27": "'" };
const decode = (text) => text.replace(/&(amp|lt|gt|quot|#39|#x27);/g, (_, name) => entities[name]);

function installText(text) {
  const pre = text.match(/<pre\b[^>]*data-copy-source[^>]*>([\s\S]*?)<\/pre>/);
  return pre ? decode(pre[1].replace(/<[^>]+>/g, "")) : "";
}

function missingAnchors(text) {
  const ids = new Set(attrValues(text, /\bid="([^"]+)"/g));
  return attrValues(text, /\bhref="#([^"]+)"/g).filter((id) => !ids.has(id));
}

function inOrder(text, phrases) {
  const places = phrases.map((phrase) => text.indexOf(phrase));
  return places.every((place, i) => place >= 0 && (i === 0 || place > places[i - 1]));
}

const checks = [
  ["one <h1>", () => count(html, /<h1[\s>]/g) === 1],
  ["h1 is hero card 1", () => /<h1[^>]*>[^<]*Stop sending decks as attachments\./.test(html)],
  ["quickstart still built", () => exists("getting-started/quickstart/index.html")],
  ["no external resource loads", () => externalResources(html), true],
  ["internal links resolve", () => brokenInternal(html), true],
  ["reduced motion handled", () => cssText().includes("prefers-reduced-motion")],
  ["install block is the real steps", () => installText(html) === INSTALL],
  ["anchor targets exist", () => missingAnchors(html), true],
  ["copy button present", () => /<button[^>]*data-copy\b/.test(html)],
  [
    "tile order",
    () =>
      inOrder(html, [
        "Upload what you already have",
        "Share inside your team",
        "Sign in with your own SSO",
      ]),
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
console.log(`landing: ${checks.length} checks passed`);
