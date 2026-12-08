import { describe, expect, it } from "vitest";
import { gatePassed, signGate } from "./link-gate";

const secret = "s".repeat(32);

describe("gate cookie", () => {
  it("passes for the link it was made for", () => {
    expect(gatePassed(signGate("l1", secret), "l1", secret)).toBe(true);
  });

  it("does not open another link", () => {
    expect(gatePassed(signGate("l1", secret), "l2", secret)).toBe(false);
  });

  it("refuses another secret, a forged value and no cookie", () => {
    expect(gatePassed(signGate("l1", "o".repeat(32)), "l1", secret)).toBe(
      false,
    );
    expect(gatePassed("l1.forged", "l1", secret)).toBe(false);
    expect(gatePassed(undefined, "l1", secret)).toBe(false);
  });
});
