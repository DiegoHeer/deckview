import { describe, expect, it } from "vitest";
import type { WorkspaceDeck } from "@/db/decks";
import { forgetDecksWithPicture, pendingThumbnails } from "./pending";

function deck(over: Partial<WorkspaceDeck>): WorkspaceDeck {
  return {
    id: "d1",
    title: "Deck",
    kind: "pptx",
    updatedAt: new Date(0),
    version: 1,
    access: "owner",
    ownerName: null,
    shareCount: 0,
    isPublic: false,
    thumbStamp: null,
    openComments: 0,
    newViews: 0,
    ...over,
  };
}

describe("pendingThumbnails", () => {
  it("keeps owner and upload decks without a picture", () => {
    const decks = [
      deck({ id: "a", access: "owner" }),
      deck({ id: "b", access: "upload" }),
    ];
    expect(pendingThumbnails(decks, new Set())).toEqual(decks);
  });

  it("skips decks the user can only view", () => {
    expect(pendingThumbnails([deck({ access: "view" })], new Set())).toEqual(
      [],
    );
  });

  it("skips decks that already have a picture", () => {
    expect(pendingThumbnails([deck({ thumbStamp: 5 })], new Set())).toEqual([]);
  });

  it("keeps html and zip decks", () => {
    const decks = [deck({ kind: "html" }), deck({ id: "z", kind: "zip" })];
    expect(pendingThumbnails(decks, new Set())).toEqual(decks);
  });

  it("skips tried id and version keys", () => {
    const decks = [deck({ id: "a", version: 2 }), deck({ id: "b" })];
    expect(pendingThumbnails(decks, new Set(["a:2"]))).toEqual([decks[1]]);
  });

  it("retries a deck whose version changed", () => {
    const decks = [deck({ id: "a", version: 3 })];
    expect(pendingThumbnails(decks, new Set(["a:2"]))).toEqual(decks);
  });

  it("keeps the given order", () => {
    const decks = [deck({ id: "z" }), deck({ id: "a" }), deck({ id: "m" })];
    expect(pendingThumbnails(decks, new Set()).map((d) => d.id)).toEqual([
      "z",
      "a",
      "m",
    ]);
  });
});

describe("forgetDecksWithPicture", () => {
  it("removes the key of a deck that has a picture", () => {
    const tried = new Set(["a:1"]);
    forgetDecksWithPicture([deck({ id: "a", thumbStamp: 5 })], tried);
    expect(tried.has("a:1")).toBe(false);
  });

  it("keeps the key of a deck without a picture", () => {
    const tried = new Set(["a:1"]);
    forgetDecksWithPicture([deck({ id: "a", thumbStamp: null })], tried);
    expect(tried.has("a:1")).toBe(true);
  });

  it("leaves keys of decks not in the list", () => {
    const tried = new Set(["a:1", "b:1"]);
    forgetDecksWithPicture([deck({ id: "a", thumbStamp: 5 })], tried);
    expect([...tried]).toEqual(["b:1"]);
  });
});
