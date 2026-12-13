import { spawn } from "node:child_process";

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

/** ffmpeg arguments that put two recordings side by side, both 720 px high. */
export function sideBySideArgs(
  left: string,
  right: string,
  output: string,
): string[] {
  return [
    "-y",
    "-i",
    left,
    "-i",
    right,
    "-filter_complex",
    "[0:v]scale=-2:720[a];[1:v]scale=-2:720[b];[a][b]hstack=inputs=2[v]",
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
