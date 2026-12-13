import { spawn } from "node:child_process";
import type { Span } from "./manifest";

export type WebpOptions = { fps: number; width: number; quality: number };

/** ffmpeg arguments that turn a recording into a looping animated WebP. */
export function webpArgs(
  input: string,
  output: string,
  opts: WebpOptions,
): string[] {
  return [
    "-y",
    "-i",
    input,
    "-vf",
    `fps=${opts.fps},scale=${opts.width}:-2:flags=lanczos`,
    "-c:v",
    "libwebp_anim",
    "-lossless",
    "0",
    "-q:v",
    String(opts.quality),
    "-compression_level",
    "6",
    "-loop",
    "0",
    "-an",
    output,
  ];
}

// The app's dark background, so a side that has not started yet looks empty.
const DARK = "0x09090b";

/**
 * ffmpeg arguments that put two recordings side by side, both 720 px high. With
 * delayRight, the right side starts that many seconds later; the left keeps its
 * last frame until the right ends.
 */
export function sideBySideArgs(
  left: string,
  right: string,
  output: string,
  opts: { delayRight?: number } = {},
): string[] {
  const delay = opts.delayRight
    ? `tpad=start_duration=${opts.delayRight}:color=${DARK},`
    : "";
  return [
    "-y",
    "-i",
    left,
    "-i",
    right,
    "-filter_complex",
    `[0:v]scale=-2:720[a];[1:v]${delay}scale=-2:720[b];[a][b]hstack=inputs=2[v]`,
    "-map",
    "[v]",
    "-c:v",
    "libvpx-vp9",
    "-crf",
    "18",
    "-b:v",
    "0",
    "-an",
    output,
  ];
}

/** ffmpeg arguments that play the second recording right after the first. */
export function concatArgs(
  first: string,
  second: string,
  output: string,
): string[] {
  const fit = "scale=1280:720,setsar=1";
  return [
    "-y",
    "-i",
    first,
    "-i",
    second,
    "-filter_complex",
    `[0:v]${fit}[a];[1:v]${fit}[b];[a][b]concat=n=2:v=1:a=0[v]`,
    "-map",
    "[v]",
    "-c:v",
    "libvpx-vp9",
    "-crf",
    "18",
    "-b:v",
    "0",
    "-an",
    output,
  ];
}

const seconds = (n: number) => Number(n.toFixed(3));

/**
 * ffmpeg arguments that keep only the given parts of a recording, joined by a short
 * crossfade, so a cut over a loading wait does not jump.
 */
export function keepArgs(
  input: string,
  output: string,
  keep: Span[],
  fade = 0.25,
): string[] {
  // xfade needs a steady frame rate; screencasts are not.
  const parts = keep.map(
    ([start, end], i) =>
      `[0:v]fps=30,trim=start=${start}:end=${end},setpts=PTS-STARTPTS[s${i}]`,
  );
  const fades: string[] = [];
  let joined = "[s0]";
  let length = keep[0][1] - keep[0][0];
  for (let i = 1; i < keep.length; i++) {
    const out = `[x${i}]`;
    const part = keep[i][1] - keep[i][0];
    // A fade longer than either side would start before the video does.
    const f = seconds(Math.min(fade, length, part));
    fades.push(
      `${joined}[s${i}]xfade=transition=fade:duration=${f}:offset=${seconds(length - f)}${out}`,
    );
    joined = out;
    length += part - f;
  }
  return [
    "-y",
    "-i",
    input,
    "-filter_complex",
    [...parts, ...fades].join(";"),
    "-map",
    joined,
    "-c:v",
    "libvpx-vp9",
    "-crf",
    "18",
    "-b:v",
    "0",
    "-an",
    output,
  ];
}

/** Runs ffmpeg; fails with the end of its output when it fails. */
export function encode(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const ffmpeg = spawn("ffmpeg", [
      "-hide_banner",
      "-loglevel",
      "error",
      ...args,
    ]);
    let err = "";
    ffmpeg.stderr.on("data", (chunk) => {
      err = (err + chunk).slice(-2000);
    });
    ffmpeg.on("error", (e) =>
      reject(new Error(`ffmpeg did not start: ${e.message}`)),
    );
    ffmpeg.on("close", (code) =>
      code === 0
        ? resolve()
        : reject(new Error(`ffmpeg failed (${code}): ${err}`)),
    );
  });
}
