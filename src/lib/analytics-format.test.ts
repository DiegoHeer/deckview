import { describe, expect, it } from "vitest";
import {
  bucketByDay,
  canSeeAnalytics,
  formatDuration,
  formatSlideTime,
  listSlides,
} from "./analytics-format";

describe("formatDuration", () => {
  it("shows seconds, minutes and hours", () => {
    expect(formatDuration(0)).toBe("0s");
    expect(formatDuration(45_000)).toBe("45s");
    expect(formatDuration(490_000)).toBe("8m 10s");
    expect(formatDuration(840_000)).toBe("14m");
    expect(formatDuration(3_900_000)).toBe("1h 05m");
  });

  it("pads seconds under ten minutes", () => {
    expect(formatDuration(242_000)).toBe("4m 02s");
  });
});

describe("formatSlideTime", () => {
  it("shows m:ss, or a dash for never seen", () => {
    expect(formatSlideTime(0)).toBe("—");
    expect(formatSlideTime(200_000)).toBe("3:20");
    expect(formatSlideTime(5_000)).toBe("0:05");
  });

  it("shows a seen slide as at least one second", () => {
    expect(formatSlideTime(300)).toBe("0:01");
  });
});

describe("listSlides", () => {
  const slide = (key: string, index: number | null, ms: number) => ({
    key,
    index,
    ms,
  });

  it("adds never-seen slides and drops whole-deck time", () => {
    const slides = listSlides([slide("", null, 9000), slide("1", 1, 500)], 3);
    expect(slides.map((s) => [s.index, s.ms])).toEqual([
      [0, 0],
      [1, 500],
      [2, 0],
    ]);
  });

  it("keeps two slides that share an index", () => {
    const slides = listSlides([slide("a", 0, 100), slide("b", 0, 200)], 2);
    expect(slides.map((s) => s.key)).toEqual(["a", "b", "#1"]);
  });

  it("adds nothing when the count is unknown", () => {
    expect(listSlides([slide("x", null, 100)], null)).toHaveLength(1);
  });
});

describe("bucketByDay", () => {
  const today = new Date(2026, 11, 8, 15, 0);
  const daysAgo = (n: number, hour = 10) => new Date(2026, 11, 8 - n, hour);

  it("counts customers and team apart, by local day, oldest first", () => {
    const buckets = bucketByDay(
      [
        { at: daysAgo(0), team: false },
        { at: daysAgo(0, 23), team: true },
        { at: daysAgo(13, 0), team: false },
        { at: daysAgo(14, 23), team: false },
      ],
      14,
      today,
    );
    expect(buckets).toHaveLength(14);
    expect(buckets[0]).toEqual({
      day: new Date(2026, 11, 8 - 13),
      customer: 1,
      team: 0,
    });
    expect(buckets[13]).toEqual({
      day: new Date(2026, 11, 8),
      customer: 1,
      team: 1,
    });
    const total = buckets.reduce((n, b) => n + b.customer + b.team, 0);
    expect(total).toBe(3);
  });
});

describe("canSeeAnalytics", () => {
  it("is for the owner and upload users only", () => {
    expect(canSeeAnalytics("owner")).toBe(true);
    expect(canSeeAnalytics("upload")).toBe(true);
    expect(canSeeAnalytics("view")).toBe(false);
    expect(canSeeAnalytics(null)).toBe(false);
  });
});
