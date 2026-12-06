import { describe, expect, it } from "vitest";
import type { ViewerVersion } from "@/db/decks";
import {
  deckSubtitle,
  oldVersionText,
  restoredText,
  versionLabel,
} from "./viewer-messages";

const version = (
  number: number,
  note: string | null = null,
): ViewerVersion => ({
  number,
  note,
  sizeBytes: 1,
  createdAt: new Date(),
  uploaderName: "Ana",
});

describe("viewer messages", () => {
  it("describes the deck", () => {
    expect(deckSubtitle("html", "owner", "Diego")).toBe("HTML · yours");
    expect(deckSubtitle("zip", "view", "Ana")).toBe("ZIP · from Ana");
    expect(deckSubtitle("pptx", "upload", null)).toBe("PPTX · from someone");
  });

  it("labels versions", () => {
    expect(versionLabel(version(3), 3)).toBe("Current");
    expect(versionLabel(version(2, "Restored from v1"), 3)).toBe(
      "Restored from v1",
    );
    expect(versionLabel(version(1), 3)).toBe("Version 1");
  });

  it("explains an old version and a restore", () => {
    expect(oldVersionText(1, 3)).toBe(
      "You are looking at v1. Links still show v3.",
    );
    expect(restoredText(1, 3)).toBe("v1 restored as v3");
  });
});
