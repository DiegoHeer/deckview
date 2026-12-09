import { describe, expect, it } from "vitest";
import {
  parseClaimBody,
  parseKeyBody,
  parseNavBody,
  parseRoomBody,
  parseSlideBody,
} from "./requests";

const slide = { version: 2, index: 3, count: 12, key: "3" };

describe("remote request bodies", () => {
  it("parses a claim with and without a phone key", () => {
    expect(parseClaimBody({ code: "c" })).toEqual({ code: "c", key: null });
    expect(parseClaimBody({ code: "c", key: "k" })).toEqual({
      code: "c",
      key: "k",
    });
    expect(parseClaimBody({ code: "c", key: 5 })).toBeNull();
    expect(parseClaimBody({ code: "c", key: "" })).toBeNull();
    expect(parseClaimBody({})).toBeNull();
  });

  it("parses each body", () => {
    expect(parseKeyBody({ key: "k" })).toEqual({ key: "k" });
    expect(parseNavBody({ key: "k", dir: "prev" })).toEqual({
      key: "k",
      dir: "prev",
    });
    expect(parseNavBody({ key: "k", dir: "start" })).toEqual({
      key: "k",
      dir: "start",
    });
    expect(parseNavBody({ key: "k", dir: "end" })).toEqual({
      key: "k",
      dir: "end",
    });
    expect(parseRoomBody({ deckId: "d" })).toEqual({ deckId: "d" });
    expect(parseSlideBody({ key: "k", slide })).toEqual({ key: "k", slide });
    expect(
      parseSlideBody({
        key: "k",
        slide: { version: 1, key: "#/2", notes: "Hi" },
      }),
    ).toEqual({ key: "k", slide: { version: 1, key: "#/2", notes: "Hi" } });
  });

  it.each([
    ["missing key", () => parseKeyBody({})],
    ["empty key", () => parseKeyBody({ key: "" })],
    ["dir up", () => parseNavBody({ key: "k", dir: "up" })],
    ["no deck", () => parseRoomBody({ deckId: 5 })],
    [
      "index -1",
      () => parseSlideBody({ key: "k", slide: { ...slide, index: -1 } }),
    ],
    [
      "index 1.5",
      () => parseSlideBody({ key: "k", slide: { ...slide, index: 1.5 } }),
    ],
    [
      "version 0",
      () => parseSlideBody({ key: "k", slide: { ...slide, version: 0 } }),
    ],
    [
      "count 0",
      () => parseSlideBody({ key: "k", slide: { ...slide, count: 0 } }),
    ],
    ["no slide key", () => parseSlideBody({ key: "k", slide: { version: 1 } })],
    [
      "long notes",
      () =>
        parseSlideBody({
          key: "k",
          slide: { ...slide, notes: "x".repeat(5001) },
        }),
    ],
    ["null body", () => parseKeyBody(null)],
    ["string body", () => parseNavBody("next")],
    ["array slide", () => parseSlideBody({ key: "k", slide: [] })],
  ])("rejects %s", (_name, parse) => {
    expect(parse()).toBeNull();
  });
});
