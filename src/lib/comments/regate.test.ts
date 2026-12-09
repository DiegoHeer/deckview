import { describe, expect, it } from "vitest";
import { isRegateRefusal, REGATE_ERROR } from "./regate";

describe("isRegateRefusal", () => {
  it("is true for the regate refusal only", () => {
    expect(isRegateRefusal({ ok: false, error: REGATE_ERROR })).toBe(true);
    expect(
      isRegateRefusal({ ok: false, error: "Comments need cookies." }),
    ).toBe(false);
  });
});
