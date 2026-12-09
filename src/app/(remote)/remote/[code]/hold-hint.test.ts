import { describe, expect, it } from "vitest";
import { holdHintSeen, markHoldHintSeen } from "./hold-hint";

function fakeStorage() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

const broken = {
  getItem: (): string | null => {
    throw new Error("private mode");
  },
  setItem: () => {
    throw new Error("private mode");
  },
};

describe("hold hint", () => {
  it("is shown until the first jump, then remembered", () => {
    const storage = fakeStorage();
    expect(holdHintSeen(storage)).toBe(false);
    markHoldHintSeen(storage);
    expect(holdHintSeen(storage)).toBe(true);
    expect(storage.items.get("dv:remote-hold-hint-seen")).toBe("1");
  });

  it("shows the hint and does not throw when storage fails", () => {
    expect(holdHintSeen(broken)).toBe(false);
    expect(() => markHoldHintSeen(broken)).not.toThrow();
  });

  it("shows the hint without localStorage", () => {
    expect(holdHintSeen()).toBe(false);
    expect(() => markHoldHintSeen()).not.toThrow();
  });
});
