import { describe, expect, it } from "vitest";
import { injectNavScript } from "./inject";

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

  it("appends the script when there is no </body>", () => {
    expect(injectNavScript("<p>no body", src)).toBe(`<p>no body${tag}`);
  });
});
