import { describe, expect, it } from "vitest";
import { browserLabel } from "./browser-label";

const EDGE_WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0";
const CHROME_MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const SAFARI_IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const FIREFOX_LINUX =
  "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0";
const CHROME_ANDROID =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

describe("browserLabel", () => {
  it("names the browser and the system", () => {
    expect(browserLabel(EDGE_WINDOWS)).toBe("Edge · Windows");
    expect(browserLabel(CHROME_MAC)).toBe("Chrome · macOS");
    expect(browserLabel(SAFARI_IPHONE)).toBe("Safari · iOS");
    expect(browserLabel(FIREFOX_LINUX)).toBe("Firefox · Linux");
    expect(browserLabel(CHROME_ANDROID)).toBe("Chrome · Android");
  });

  it("names only the browser when the system is unknown", () => {
    expect(browserLabel("Mozilla/5.0 (FreeBSD amd64) Firefox/133.0")).toBe(
      "Firefox",
    );
  });

  it("says unknown for an empty or strange user agent", () => {
    expect(browserLabel(null)).toBe("Unknown browser");
    expect(browserLabel("")).toBe("Unknown browser");
    expect(browserLabel("curl/8.0")).toBe("Unknown browser");
  });
});
