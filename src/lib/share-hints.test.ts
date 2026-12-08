import { describe, expect, it } from "vitest";
import type { ShareView } from "./share-change";
import { listHint, searchHint } from "./share-hints";

const person = (n: number) => ({
  userId: `u${n}`,
  name: `Person ${n}`,
  email: `p${n}@example.com`,
});

function view(over: Partial<ShareView> = {}): ShareView {
  return {
    owner: { name: "Owner", email: "owner@example.com" },
    shares: [],
    candidates: [person(1)],
    canInvite: true,
    signInUrl: null,
    ...over,
  };
}

describe("searchHint", () => {
  it("asks an admin for a full email when no one matches", () => {
    expect(searchHint(view(), "zzz", 0)).toBe(
      "No one found. Type a full email to invite.",
    );
  });

  it("says only no one found to a member", () => {
    expect(searchHint(view({ canInvite: false }), "zzz", 0)).toBe(
      "No one found.",
    );
  });

  it("says nothing while there are matches or the field is empty", () => {
    expect(searchHint(view(), "Person", 1)).toBeNull();
    expect(searchHint(view(), "  ", 0)).toBeNull();
  });

  it("says nothing when the text matches someone who has access", () => {
    const shared = view({ shares: [{ ...person(2), access: "view" }] });
    expect(searchHint(shared, "Person 2", 0)).toBeNull();
    expect(searchHint(shared, "owner", 0)).toBeNull();
  });

  it("says nothing for a full email: the invite line covers it", () => {
    expect(searchHint(view(), "new@example.com", 0)).toBeNull();
  });

  it("says everyone has access when no one is left to add", () => {
    const all = view({
      candidates: [],
      shares: [{ ...person(1), access: "view" }],
    });
    expect(searchHint(all, "", 0)).toBe("Everyone has access");
  });
});

describe("listHint", () => {
  it("notes a deck that is not shared yet", () => {
    expect(listHint(view())).toBe("Not shared with anyone yet");
  });

  it("says nothing once someone has access", () => {
    expect(listHint(view({ shares: [{ ...person(1), access: "view" }] }))).toBe(
      null,
    );
  });
});
