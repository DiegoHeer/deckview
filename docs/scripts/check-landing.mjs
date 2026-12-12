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

function meta(text, key) {
  const tag = (text.match(/<meta\b[^>]*>/g) ?? []).find((t) =>
    new RegExp(`\\b(property|name)="${key}"`).test(t),
  );
  return tag ? decode(tag.match(/\bcontent="([^"]*)"/)?.[1] ?? "") : undefined;
}

// A PNG stores its width and height as two big-endian 32-bit numbers at bytes 16-23.
function pngSize(path) {
  const bytes = readFileSync(dist + path);
  return `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`;
}

// WAI-ARIA tabs: one tablist, five tabs, each pointing at a tabpanel, one selected and focusable.
function tabsWired(text) {
  const tabs = text.match(/<button\b[^>]*role="tab"[^>]*>/g) ?? [];
  const panelIds = new Set(
    (text.match(/<div\b[^>]*role="tabpanel"[^>]*>/g) ?? []).map((tag) => tag.match(/\bid="([^"]+)"/)?.[1]),
  );
  const selected = tabs.filter((tag) => tag.includes('aria-selected="true"'));
  const focusable = tabs.filter((tag) => tag.includes('tabindex="0"'));
  return (
    count(text, /<[a-z]+\b[^>]*role="tablist"/g) === 1 &&
    tabs.length === 5 &&
    tabs.every((tag) => panelIds.has(tag.match(/\baria-controls="([^"]+)"/)?.[1])) &&
    selected.length === 1 &&
    focusable.length === 1 &&
    selected[0] === focusable[0]
  );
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
  [
    "og tags",
    () =>
      ["og:title", "og:description", "og:url", "og:image"].every((key) => meta(html, key)) &&
      meta(html, "twitter:card") === "summary_large_image",
  ],
  [
    "og urls absolute",
    () =>
      meta(html, "og:url") === "https://diegoheer.github.io/deckview/" &&
      meta(html, "og:image") === "https://diegoheer.github.io/deckview/og.png",
  ],
  ["og image exists", () => exists("og.png") && pngSize("og.png") === "1200x630"],
  ["share loop", () => html.includes('aria-label="DeckView in action"')],
  [
    "share loop words",
    () =>
      [
        "decks.example.com/s/brave-otter",
        "Share a two-word link",
        "Scan the code with your phone",
        "Present from your pocket",
        "Connected",
      ].every((text) => html.includes(text)),
  ],
  ["tabs wired", () => tabsWired(html)],
  [
    "tab panels use the app's words",
    () =>
      [
        "Links always show the newest version.",
        "Ask for email",
        "Allow download",
        "Allow older versions",
        "The link stops after this day",
        "Unknown visitor 1",
        "Speaker notes from your .pptx",
        "Where does this Q3 jump come from?",
        "Post",
      ].every((text) => html.includes(text)),
  ],
  ["how link", () => html.includes('href="#how"')],
  ["star count slot", () => /<a[^>]*class="github"[\s\S]*?<span[^>]*data-stars[^>]*hidden/.test(html)],
  [
    "step controls",
    () =>
      count(html, /data-steps\b/g) === 2 &&
      count(html, /data-step-prev/g) === 2 &&
      count(html, /data-step-next/g) === 2,
  ],
  ["phone menu", () => /popovertarget="site-menu"/.test(html) && /id="site-menu"[^>]*popover/.test(html)],
  ["qr codes link to the site", () => count(html, /data-qr="https:\/\/diegoheer\.github\.io\/deckview\/"/g) === 2],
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
