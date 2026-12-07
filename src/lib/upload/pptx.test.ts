import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UploadError } from "./errors";
import { makeConvertPptx, sanitizePptx } from "./pptx";

const THEME_ELEMENTS =
  '<a:themeElements><a:clrScheme name="Main"><a:dk2><a:srgbClr val="000000"/></a:dk2></a:clrScheme></a:themeElements>';
const THEME = `<?xml version="1.0"?><a:theme>${THEME_ELEMENTS}<a:extraClrSchemeLst><a:extraClrScheme><a:clrScheme name="Extra"><a:dk2><a:srgbClr val="523E26"/></a:dk2></a:clrScheme></a:extraClrScheme></a:extraClrSchemeLst></a:theme>`;

async function codeOf(run: () => unknown): Promise<string> {
  try {
    await run();
  } catch (error) {
    if (error instanceof UploadError) return error.code;
    throw error;
  }
  return "no error";
}

describe("sanitizePptx", () => {
  it("empties the extra colour schemes and keeps the rest", () => {
    const slide = strToU8("<p:sld>slide</p:sld>");
    const input = zipSync({
      "[Content_Types].xml": strToU8("<Types/>"),
      "ppt/theme/theme1.xml": strToU8(THEME),
      "ppt/slides/slide1.xml": slide,
    });
    const out = unzipSync(sanitizePptx(input));
    const theme = strFromU8(out["ppt/theme/theme1.xml"]);
    expect(theme).toContain(THEME_ELEMENTS);
    expect(theme).toContain("<a:extraClrSchemeLst/>");
    expect(theme).not.toContain("523E26");
    expect(out["ppt/slides/slide1.xml"]).toEqual(slide);
    expect(Object.keys(out)).toEqual([
      "[Content_Types].xml",
      "ppt/theme/theme1.xml",
      "ppt/slides/slide1.xml",
    ]);
  });

  it("refuses a file that is not a zip", async () => {
    const junk = new TextEncoder().encode("not a zip");
    expect(await codeOf(() => sanitizePptx(junk))).toBe("pptx_broken");
  });

  it("refuses a zip with too many entries", async () => {
    const entries: Record<string, Uint8Array> = {};
    for (let i = 0; i < 2001; i++) entries[`f${i}.xml`] = strToU8("x");
    expect(await codeOf(() => sanitizePptx(zipSync(entries)))).toBe(
      "pptx_broken",
    );
  });

  it("refuses a zip that unpacks to more than 100 MB", async () => {
    const big = new Uint8Array(104_857_601);
    const bomb = zipSync({ "big.xml": big }, { level: 9 });
    expect(await codeOf(() => sanitizePptx(bomb))).toBe("pptx_broken");
    // Packing 100 MB takes about 4 s on its own.
  }, 30_000);
});

describe("makeConvertPptx", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "deckview-pptx-"));
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(dir, { recursive: true, force: true });
  });

  function fakeBin(body: string): string {
    const bin = join(dir, "office2pdf");
    writeFileSync(bin, `#!/bin/sh\n${body}\n`);
    chmodSync(bin, 0o755);
    return bin;
  }

  function convert(body: string, timeoutMs = 5000) {
    const run = makeConvertPptx({ bin: fakeBin(body), fonts: dir, timeoutMs });
    return run(join(dir, "in.pptx"), join(dir, "out.pdf"));
  }

  it("writes the pdf at the output path", async () => {
    await convert('printf "%%PDF-1.7" > "$3"');
    expect(existsSync(join(dir, "out.pdf"))).toBe(true);
  });

  it("fails when the converter exits with an error", async () => {
    expect(await codeOf(() => convert("echo bad >&2; exit 1"))).toBe(
      "pptx_broken",
    );
  });

  it("fails when the converter writes no pdf", async () => {
    expect(await codeOf(() => convert("exit 0"))).toBe("pptx_broken");
  });

  it("blames the server when the converter is missing", async () => {
    const run = makeConvertPptx({
      bin: join(dir, "missing"),
      fonts: dir,
      timeoutMs: 5000,
    });
    expect(
      await codeOf(() => run(join(dir, "in.pptx"), join(dir, "out.pdf"))),
    ).toBe("server_error");
  });

  it("runs at most two conversions at once", async () => {
    const log = join(dir, "log");
    const body = `echo start >> "${log}"; sleep 0.3; echo end >> "${log}"; printf "%%PDF" > "$3"`;
    const run = makeConvertPptx({
      bin: fakeBin(body),
      fonts: dir,
      timeoutMs: 5000,
    });
    await Promise.all(
      [1, 2, 3].map((n) => run(join(dir, "in.pptx"), join(dir, `out${n}.pdf`))),
    );
    const lines = readFileSync(log, "utf8").trim().split("\n");
    expect(lines.slice(0, 3)).toEqual(["start", "start", "end"]);
  });

  it("stops a converter that hangs", async () => {
    const start = Date.now();
    expect(await codeOf(() => convert("exec sleep 5", 200))).toBe(
      "pptx_broken",
    );
    expect(Date.now() - start).toBeLessThan(2000);
  });
});
