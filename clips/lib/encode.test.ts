import { describe, expect, it } from "vitest";
import { concatArgs, keepArgs, sideBySideArgs, webpArgs } from "./encode";

const flagValue = (args: string[], flag: string) =>
  args[args.indexOf(flag) + 1];

describe("webpArgs", () => {
  const args = webpArgs("in.webm", "out.webp", {
    fps: 15,
    width: 960,
    quality: 70,
  });

  it("makes a looping lossy animated WebP without sound", () => {
    expect(flagValue(args, "-c:v")).toBe("libwebp_anim");
    expect(flagValue(args, "-q:v")).toBe("70");
    expect(flagValue(args, "-loop")).toBe("0");
    expect(args).toContain("-an");
    expect(flagValue(args, "-i")).toBe("in.webm");
    expect(args.at(-1)).toBe("out.webp");
  });

  it("drops the frame rate and scales to the width", () => {
    const vf = flagValue(args, "-vf");
    expect(vf).toContain("fps=15");
    expect(vf).toContain("scale=960:-2:flags=lanczos");
  });
});

describe("sideBySideArgs", () => {
  it("stacks the two recordings side by side", () => {
    const args = sideBySideArgs("a.webm", "b.webm", "ab.webm");
    expect(flagValue(args, "-filter_complex")).toContain("hstack");
    expect(args.filter((a) => a === "-i")).toHaveLength(2);
    expect(args.at(-1)).toBe("ab.webm");
  });

  it("starts the right side later when asked, on a dark frame", () => {
    const filter = flagValue(
      sideBySideArgs("a.webm", "b.webm", "ab.webm", { delayRight: 9.5 }),
      "-filter_complex",
    );
    expect(filter).toContain("[1:v]tpad=start_duration=9.5:color=0x09090b");
  });
});

describe("concatArgs", () => {
  it("plays the second recording after the first, both 1280x720", () => {
    const args = concatArgs("a.webm", "b.webm", "ab.webm");
    const filter = flagValue(args, "-filter_complex");
    expect(filter).toContain("scale=1280:720");
    expect(filter).toContain("concat=n=2:v=1:a=0");
    expect(args.filter((a) => a === "-i")).toHaveLength(2);
    expect(args.at(-1)).toBe("ab.webm");
  });
});

describe("keepArgs", () => {
  it("keeps each part and joins them with a short fade", () => {
    const args = keepArgs("in.webm", "out.webm", [
      [0, 3],
      [6.5, 12],
    ]);
    const filter = flagValue(args, "-filter_complex");
    expect(filter).toContain("trim=start=0:end=3");
    expect(filter).toContain("trim=start=6.5:end=12");
    expect(filter).toContain("xfade=transition=fade:duration=0.25:offset=2.75");
    expect(args.at(-1)).toBe("out.webm");
  });

  it("chains the fades by the running length", () => {
    const filter = flagValue(
      keepArgs("in.webm", "out.webm", [
        [0, 2],
        [4, 7],
        [9, 12],
      ]),
      "-filter_complex",
    );
    expect(filter).toContain("offset=1.75");
    // 2 + 3 - 0.25 = 4.75 long after the first fade.
    expect(filter).toContain("offset=4.5");
  });

  it("shortens a fade so it never runs past a short part", () => {
    const filter = flagValue(
      keepArgs("in.webm", "out.webm", [
        [0, 0.1],
        [2, 2.15],
        [4, 7],
      ]),
      "-filter_complex",
    );
    expect(filter).not.toMatch(/offset=-/);
    expect(filter).toContain("duration=0.1:offset=0");
    // 0.1 + 0.15 - 0.1 = 0.15 long; the next fade can only be 0.15.
    expect(filter).toContain("duration=0.15:offset=0");
  });

  it("only trims a single part", () => {
    const filter = flagValue(
      keepArgs("in.webm", "out.webm", [[0, 12]]),
      "-filter_complex",
    );
    expect(filter).toContain("trim=start=0:end=12");
    expect(filter).not.toContain("xfade");
  });
});
