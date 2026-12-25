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
import { strToU8, unzipSync, zipSync } from "fflate";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UploadError } from "./errors";
import { makeConvertPptx, repackPptx } from "./pptx";

async function codeOf(run: () => unknown): Promise<string> {
  try {
    await run();
  } catch (error) {
    if (error instanceof UploadError) return error.code;
    throw error;
  }
  return "no error";
}

describe("repackPptx", () => {
  it("keeps the entries of a zip within the limits", () => {
    const slide = strToU8("<p:sld/>");
    const out = unzipSync(
      repackPptx(zipSync({ "ppt/slides/slide1.xml": slide })),
    );
    expect(out["ppt/slides/slide1.xml"]).toEqual(slide);
  });

  it("cuts an entry to the size the zip claims", () => {
    const zip = zipSync({ "big.xml": new Uint8Array(5_000_000) }, { level: 9 });
    const view = new DataView(zip.buffer);
    const directory = view.getUint32(zip.length - 22 + 16, true);
    view.setUint32(directory + 24, 10, true);
    expect(unzipSync(repackPptx(zip))["big.xml"]).toHaveLength(10);
  });

  it("refuses a file that is not a zip", async () => {
    const junk = new TextEncoder().encode("not a zip");
    expect(await codeOf(() => repackPptx(junk))).toBe("pptx_broken");
  });

  it("refuses a zip with too many entries", async () => {
    const entries: Record<string, Uint8Array> = {};
    for (let i = 0; i < 2001; i++) entries[`f${i}.xml`] = strToU8("x");
    expect(await codeOf(() => repackPptx(zipSync(entries)))).toBe(
      "pptx_broken",
    );
  });

  it("refuses a zip that unpacks to more than 100 MB", async () => {
    const big = new Uint8Array(104_857_601);
    const bomb = zipSync({ "big.xml": big }, { level: 9 });
    expect(await codeOf(() => repackPptx(bomb))).toBe("pptx_broken");
    // Packing 100 MB takes about 4 s on its own.
  }, 30_000);
});

describe("makeConvertPptx", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "deckview-pptx-"));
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
