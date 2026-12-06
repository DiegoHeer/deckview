import { execFile } from "node:child_process";
import { statSync } from "node:fs";
import {
  strFromU8,
  strToU8,
  type UnzipFileInfo,
  unzipSync,
  zipSync,
} from "fflate";
import { UploadError } from "./errors";
import { ZIP_LIMITS } from "./limits";

const THEME = /^ppt\/theme\/theme\d+\.xml$/;
const EXTRA_SCHEMES = /<a:extraClrSchemeLst>[\s\S]*?<\/a:extraClrSchemeLst>/g;
const DEFAULT_FONTS = "/usr/share/fonts/truetype/crosextra";
const TIMEOUT_MS = 60_000;

export type ConvertPptx = (
  inputPath: string,
  outputPdf: string,
) => Promise<void>;

export function sanitizePptx(bytes: Uint8Array): Uint8Array {
  try {
    const entries: Record<string, Uint8Array> = unzipSync(bytes, {
      filter: withinLimits(),
    });
    for (const name of Object.keys(entries)) {
      // office2pdf takes the theme colours from the last extra scheme (#2508).
      if (THEME.test(name)) entries[name] = stripExtraSchemes(entries[name]);
    }
    return zipSync(entries, { level: 0 });
  } catch {
    throw new UploadError("pptx_broken");
  }
}

export function makeConvertPptx(options: {
  bin: string;
  fonts: string;
  timeoutMs: number;
}): ConvertPptx {
  const { bin, fonts, timeoutMs } = options;
  return (inputPath, outputPdf) =>
    new Promise((done, fail) => {
      const args = [inputPath, "-o", outputPdf, "--font-path", fonts];
      const settings = {
        timeout: timeoutMs,
        killSignal: "SIGKILL" as const,
        maxBuffer: 10 * 1024 * 1024,
      };
      execFile(bin, args, settings, (error, _stdout, stderr) => {
        if (!error && hasContent(outputPdf)) return done();
        console.error(
          "office2pdf failed:",
          error?.message ?? "no pdf written",
          String(stderr).slice(-500),
        );
        fail(new UploadError("pptx_broken"));
      });
    });
}

export const convertPptx: ConvertPptx = (inputPath, outputPdf) =>
  makeConvertPptx({
    bin: process.env.OFFICE2PDF_BIN || "office2pdf",
    fonts: process.env.OFFICE2PDF_FONTS || DEFAULT_FONTS,
    timeoutMs: TIMEOUT_MS,
  })(inputPath, outputPdf);

// Runs on the central directory before anything is inflated.
function withinLimits() {
  let files = 0;
  let unpacked = 0;
  return (file: UnzipFileInfo) => {
    files += 1;
    unpacked += file.originalSize;
    if (files > ZIP_LIMITS.maxFiles || unpacked > ZIP_LIMITS.maxUnpackedBytes) {
      throw new Error("over the zip limits");
    }
    return true;
  };
}

// latin1 maps each byte to one char, so the bytes around the match stay as they are.
function stripExtraSchemes(xml: Uint8Array): Uint8Array {
  const text = strFromU8(xml, true);
  return strToU8(text.replace(EXTRA_SCHEMES, "<a:extraClrSchemeLst/>"), true);
}

function hasContent(path: string): boolean {
  try {
    return statSync(path).size > 0;
  } catch {
    return false;
  }
}
