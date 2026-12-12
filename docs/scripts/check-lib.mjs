// Helpers shared by the build checks (check-landing.mjs, check-docs.mjs).
import { existsSync, readdirSync, readFileSync } from "node:fs";

export const readPage = (dist, path) => readFileSync(dist + path, "utf8");
export const count = (text, regex) => (text.match(regex) ?? []).length;
export const attrValues = (text, regex) => [...text.matchAll(regex)].map((m) => m[1]);

// The page's inline styles plus every built stylesheet.
export function cssText(html, dist) {
  const inline = attrValues(html, /<style[^>]*>([\s\S]*?)<\/style>/g).join("\n");
  const assets = `${dist}_astro/`;
  const files = existsSync(assets) ? readdirSync(assets).filter((f) => f.endsWith(".css")) : [];
  return [inline, ...files.map((f) => readFileSync(assets + f, "utf8"))].join("\n");
}

export function externalResources(html, dist) {
  const isExternal = (url) => /^(https?:)?\/\//.test(url);
  const loadingLinks = (html.match(/<link\b[^>]*>/g) ?? []).filter(
    (tag) => !/rel="(canonical|alternate)"/.test(tag),
  );
  const loaded = [
    ...loadingLinks.flatMap((tag) => attrValues(tag, /\bhref="([^"]+)"/g)),
    ...attrValues(html, /<script\b[^>]*\bsrc="([^"]+)"/g),
    ...attrValues(html, /<img\b[^>]*\bsrc="([^"]+)"/g),
    ...attrValues(cssText(html, dist), /url\(\s*["']?([^"')]+)/g),
  ];
  return loaded.filter(isExternal);
}
