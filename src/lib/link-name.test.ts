import { describe, expect, it, vi } from "vitest";
import {
  generateLinkName,
  linkNameError,
  normaliseLinkName,
} from "./link-name";

describe("normaliseLinkName", () => {
  it("lowercases and turns spaces into hyphens", () => {
    expect(normaliseLinkName("KVE Pitch")).toBe("kve-pitch");
  });

  it("turns a run of spaces into one hyphen", () => {
    expect(normaliseLinkName("a  b")).toBe("a-b");
  });

  it("drops other characters", () => {
    expect(normaliseLinkName("Café!")).toBe("caf");
  });

  it("keeps a trailing hyphen while typing", () => {
    expect(normaliseLinkName("KVE Pitch ")).toBe("kve-pitch-");
  });
});

describe("linkNameError", () => {
  it("accepts a good name", () => {
    expect(linkNameError("kve-pitch")).toBeNull();
  });

  it("needs 3 to 40 characters", () => {
    expect(linkNameError("ab")).toBe("Use 3 to 40 characters.");
    expect(linkNameError("a".repeat(41))).toBe("Use 3 to 40 characters.");
  });

  it("allows only a-z, 0-9 and hyphens", () => {
    expect(linkNameError("kve_pitch")).toBe("Use only a–z, 0–9 and hyphens.");
  });

  it("refuses a hyphen at the start or end", () => {
    expect(linkNameError("-kve")).toBe("No hyphen at the start or end.");
    expect(linkNameError("kve-")).toBe("No hyphen at the start or end.");
    expect(linkNameError(normaliseLinkName("KVE Pitch "))).toBe(
      "No hyphen at the start or end.",
    );
  });

  it("refuses double hyphens", () => {
    expect(linkNameError("kve--pitch")).toBe("Use single hyphens only.");
  });
});

describe("generateLinkName", () => {
  it("uses two friendly words", () => {
    expect(
      generateLinkName(
        () => false,
        () => "graceful-camel",
      ),
    ).toBe("graceful-camel");
  });

  it("tries again when the name is longer than 20 characters", () => {
    const words = vi
      .fn<() => string>()
      .mockReturnValueOnce("a".repeat(21))
      .mockReturnValueOnce("b".repeat(21))
      .mockReturnValueOnce("c".repeat(21))
      .mockReturnValue("ok-name");
    expect(generateLinkName(() => false, words)).toBe("ok-name");
  });

  it("adds 2 digits after 10 taken tries", () => {
    const words = vi.fn(() => "graceful-camel");
    const taken = (name: string) => !/\d/.test(name);
    expect(generateLinkName(taken, words, () => "42")).toBe(
      "graceful-camel-42",
    );
    expect(words).toHaveBeenCalledTimes(10);
  });

  it("gives up when no free name turns up", () => {
    expect(() =>
      generateLinkName(
        () => true,
        () => "graceful-camel",
        () => "42",
      ),
    ).toThrow("No free link name");
  });

  it("tries other digits when those are taken too", () => {
    const taken = (name: string) =>
      !/\d/.test(name) || name === "graceful-camel-42";
    const digits = vi
      .fn<() => string>()
      .mockReturnValueOnce("42")
      .mockReturnValue("07");
    expect(generateLinkName(taken, () => "graceful-camel", digits)).toBe(
      "graceful-camel-07",
    );
  });
});
