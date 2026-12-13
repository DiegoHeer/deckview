import { describe, expect, it } from "vitest";
import { fileCard, pointerScript, restorePoint } from "./pointer";

describe("restorePoint", () => {
  it("reads a saved position", () => {
    expect(restorePoint('{"x":40,"y":50}')).toEqual({ x: 40, y: 50 });
  });

  it("gives nothing for no or broken data", () => {
    expect(restorePoint(null)).toBeNull();
    expect(restorePoint("junk")).toBeNull();
    expect(restorePoint('{"x":"a"}')).toBeNull();
  });
});

describe("fileCard", () => {
  it("splits a file name into its tag and name", () => {
    expect(fileCard("Northwind proposal.pptx")).toEqual({
      tag: "PPTX",
      name: "Northwind proposal",
    });
    expect(fileCard("Northwind website proposal.html")).toEqual({
      tag: "HTML",
      name: "Northwind website proposal",
    });
  });
});

describe("pointerScript", () => {
  it("embeds the helpers and the page hooks", () => {
    const script = pointerScript();
    for (const part of [
      "dv-pointer",
      "__dvPoint",
      "__dvPress",
      "__dvCarry",
      "__dvWhere",
    ]) {
      expect(script).toContain(part);
    }
  });

  it("is valid JavaScript", () => {
    expect(() => new Function(pointerScript())).not.toThrow();
  });
});
