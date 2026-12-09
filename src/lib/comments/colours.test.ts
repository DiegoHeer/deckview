import { describe, expect, it } from "vitest";
import { COMMENT_COLOURS, colourFor, personKey, writerColour } from "./colours";

const note = {
  id: "n1",
  parentId: null,
  authorUserId: null,
  authorEmail: null,
};

describe("colourFor", () => {
  it("returns a palette member, the same one every time", () => {
    for (const key of ["u:a", "e:b@x.com", "n:t1", ""]) {
      expect(COMMENT_COLOURS).toContain(colourFor(key));
      expect(colourFor(key)).toBe(colourFor(key));
    }
  });

  it("spreads different people over the palette", () => {
    const used = new Set(
      Array.from({ length: 64 }, (_, i) => colourFor(`u:${i}`)),
    );
    expect(used.size).toBeGreaterThan(4);
  });
});

describe("personKey", () => {
  it("keys a team note by user id", () => {
    expect(personKey({ ...note, authorUserId: "sam" })).toBe("u:sam");
  });

  it("keys a guest note by lowercased email", () => {
    const upper = personKey({ ...note, authorEmail: "Sam@X.com" });
    expect(upper).toBe(personKey({ ...note, authorEmail: "sam@x.com" }));
    expect(upper).toBe("e:sam@x.com");
  });

  it("keys a former member's note by its thread", () => {
    expect(personKey(note)).toBe("n:n1");
    expect(personKey({ ...note, id: "r1", parentId: "n1" })).toBe("n:n1");
  });
});

describe("writerColour", () => {
  it("gives a writer the colour their posted notes get", () => {
    const team = { ...note, authorUserId: "sam" };
    const guest = { ...note, authorEmail: "Sam@X.com" };
    expect(writerColour({ userId: "sam" })).toBe(colourFor(personKey(team)));
    expect(writerColour({ email: "sam@x.com" })).toBe(
      colourFor(personKey(guest)),
    );
  });
});
