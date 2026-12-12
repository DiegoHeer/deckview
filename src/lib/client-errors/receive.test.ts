import { describe, expect, it } from "vitest";
import { hidePathSecrets, parseReport } from "./receive";

describe("hidePathSecrets", () => {
  it("hides deck tokens, link names and remote codes", () => {
    expect(
      hidePathSecrets(
        'Missing PDF "https://dv.example/d/tok3n-secret/deck.pdf". at /s/blue-fox (and /remote/AB12?x=1)',
      ),
    ).toBe(
      'Missing PDF "https://dv.example/d/[hidden]/deck.pdf". at /s/[hidden] (and /remote/[hidden]?x=1)',
    );
  });

  it("hides them in an encoded URL", () => {
    expect(hidePathSecrets("/sign-in?next=%2Fs%2Fblue-fox&x=1")).toBe(
      "/sign-in?next=/s/[hidden]&x=1",
    );
    expect(hidePathSecrets("?next=%2fd%2ftok%2Fdeck.pdf")).toBe(
      "?next=/d/[hidden]%2Fdeck.pdf",
    );
  });

  it("keeps other paths", () => {
    expect(hidePathSecrets("at /decks/abc/page.tsx:12")).toBe(
      "at /decks/abc/page.tsx:12",
    );
  });
});

describe("parseReport", () => {
  it("hides secrets in the message and the stack", () => {
    expect(
      parseReport({
        source: "pdf-slide",
        message: "Missing PDF /d/tok/deck.pdf",
        stack: "at load (/d/tok/x.js:1)",
      }),
    ).toEqual({
      source: "pdf-slide",
      message: "Missing PDF /d/[hidden]/deck.pdf",
      stack: "at load (/d/[hidden]/x.js:1)",
    });
  });
});
