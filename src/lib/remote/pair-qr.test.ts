import { describe, expect, it } from "vitest";
import { pairQr } from "./pair-qr";

describe("pairQr", () => {
  it("points at the phone page", async () => {
    const qr = await pairQr("https://x.test", "abc");
    expect(qr.pairUrl).toBe("https://x.test/remote/abc");
    expect(qr.qrSvg.startsWith("<svg")).toBe(true);
  });
});
