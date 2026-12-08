import { describe, expect, it } from "vitest";
import { injectBase, injectNavScript, injectViewerStyle } from "./inject";

const src = "/d/tok/__dv/nav.js";
const tag = `<script src="${src}"></script>`;
const count = (html: string) => html.split(tag).length - 1;

describe("injectNavScript", () => {
  it("puts the script before </body>", () => {
    expect(injectNavScript("<body>x</body>", src)).toBe(`<body>x${tag}</body>`);
  });

  it("finds </BODY> in capitals", () => {
    expect(injectNavScript("<BODY>x</BODY></HTML>", src)).toBe(
      `<BODY>x${tag}</BODY></HTML>`,
    );
  });

  it("uses the last </body>", () => {
    const html = "<script>'</body>'</script></body>";
    const out = injectNavScript(html, src);
    expect(count(out)).toBe(1);
    expect(out.endsWith(`${tag}</body>`)).toBe(true);
  });

  it("puts a <base> right after <head>, or first", () => {
    const base = '<base href="/d/t/sub/">';
    expect(injectBase('<html><head lang="x"><title>', "/d/t/sub/")).toBe(
      `<html><head lang="x">${base}<title>`,
    );
    expect(injectBase("<p>x", "/d/t/sub/")).toBe(`${base}<p>x`);
    expect(injectBase("<header></header><p>x", "/d/t/sub/")).toBe(
      `${base}<header></header><p>x`,
    );
  });

  it("keeps the page's own <base>", () => {
    const html = '<head><base href="https://x/"></head>';
    expect(injectBase(html, "/d/t/sub/")).toBe(html);
  });

  it("appends the script when there is no </body>", () => {
    expect(injectNavScript("<p>no body", src)).toBe(`<p>no body${tag}`);
  });
});

describe("injectViewerStyle", () => {
  const style = "<style>#hint{display:none!important}</style>";

  it("hides the deck's own key hint, before the last </body>", () => {
    expect(injectViewerStyle("<body>x</body>")).toBe(`<body>x${style}</body>`);
  });

  it("appends the style when there is no </body>", () => {
    expect(injectViewerStyle("<p>x")).toBe(`<p>x${style}`);
  });
});
