import { describe, expect, it } from "vitest";
import {
  canDeleteNote,
  canEditNote,
  canResolveThread,
  canSeeThread,
  type GuestActor,
  isAuthor,
  isSameGuest,
  type NoteAuthor,
  type UserActor,
} from "./rules";

const owner: UserActor = { kind: "user", userId: "o", access: "owner" };
const viewer: UserActor = { kind: "user", userId: "v", access: "view" };
const uploader: UserActor = { kind: "user", userId: "u", access: "upload" };
const gone: UserActor = { kind: "user", userId: "x", access: null };

function guest(
  email: string,
  verified: boolean,
  visitorId: string,
): GuestActor {
  return { kind: "guest", email, verified, visitorId, linkId: "l1" };
}

const jan = guest("jan@c.com", false, "b1");
const janOtherBrowser = guest("jan@c.com", false, "b2");
const janVerified = guest("jan@c.com", true, "b3");
const piet = guest("piet@c.com", true, "b9");

const janNote: NoteAuthor = {
  authorUserId: null,
  authorEmail: "jan@c.com",
  authorVisitorId: "b1",
  authorVerified: false,
};
const janVerifiedNote: NoteAuthor = {
  ...janNote,
  authorVisitorId: "b3",
  authorVerified: true,
};
const teamNote: NoteAuthor = {
  authorUserId: "v",
  authorEmail: null,
  authorVisitorId: null,
  authorVerified: false,
};
const alive = { deletedAt: null };
const deleted = { deletedAt: new Date() };

describe("isSameGuest", () => {
  it("matches the same email and browser", () => {
    expect(isSameGuest(jan, janNote)).toBe(true);
  });
  it("compares email case-insensitively", () => {
    expect(isSameGuest(guest("Jan@C.com", false, "b1"), janNote)).toBe(true);
  });
  it("rejects another email", () => {
    expect(isSameGuest(piet, janNote)).toBe(false);
  });
  it("rejects another browser when unverified", () => {
    expect(isSameGuest(janOtherBrowser, janNote)).toBe(false);
  });
  it("does not let a verified actor take over an unverified note from another browser", () => {
    expect(isSameGuest(janVerified, janNote)).toBe(false);
  });
  it("matches verified on both sides from any browser", () => {
    expect(isSameGuest(guest("jan@c.com", true, "b7"), janVerifiedNote)).toBe(
      true,
    );
  });
  it("does not match an unverified actor on a verified note from another browser", () => {
    expect(isSameGuest(jan, janVerifiedNote)).toBe(false);
  });
  it("never matches a team note", () => {
    expect(isSameGuest(jan, teamNote)).toBe(false);
    expect(
      isSameGuest(jan, {
        ...teamNote,
        authorEmail: "jan@c.com",
        authorVisitorId: "b1",
      }),
    ).toBe(false);
  });
  it("never matches a note without an email", () => {
    expect(isSameGuest(jan, { ...janNote, authorEmail: null })).toBe(false);
  });
});

describe("isAuthor", () => {
  it("matches a user by id", () => {
    expect(isAuthor(viewer, teamNote)).toBe(true);
    expect(isAuthor(owner, teamNote)).toBe(false);
  });
  it("matches a guest by isSameGuest", () => {
    expect(isAuthor(jan, janNote)).toBe(true);
    expect(isAuthor(janOtherBrowser, janNote)).toBe(false);
  });
  it("does not match a user on a guest note or a guest on a team note", () => {
    expect(isAuthor(viewer, janNote)).toBe(false);
    expect(isAuthor(jan, teamNote)).toBe(false);
  });
});

describe("canSeeThread", () => {
  it.each([
    ["owner", owner],
    ["viewer", viewer],
    ["uploader", uploader],
  ])("lets %s see team and guest threads", (_n, actor) => {
    expect(canSeeThread(actor, teamNote)).toBe(true);
    expect(canSeeThread(actor, janNote)).toBe(true);
  });
  it("hides everything from a user without access", () => {
    expect(canSeeThread(gone, teamNote)).toBe(false);
    expect(canSeeThread(gone, janNote)).toBe(false);
  });
  it("shows a guest their own unverified thread", () => {
    expect(canSeeThread(jan, janNote)).toBe(true);
  });
  it("hides it from the same email in another browser", () => {
    expect(canSeeThread(janOtherBrowser, janNote)).toBe(false);
  });
  it("hides an unverified thread from the verified same email", () => {
    expect(canSeeThread(janVerified, janNote)).toBe(false);
  });
  it("shows a verified thread from any browser", () => {
    expect(
      canSeeThread(janVerified, { ...janVerifiedNote, authorVisitorId: "zz" }),
    ).toBe(true);
  });
  it("hides another guest's thread", () => {
    expect(canSeeThread(piet, janNote)).toBe(false);
    expect(canSeeThread(piet, janVerifiedNote)).toBe(false);
  });
  it("hides team threads from any guest", () => {
    expect(canSeeThread(jan, teamNote)).toBe(false);
    expect(canSeeThread(janVerified, teamNote)).toBe(false);
    expect(canSeeThread(piet, teamNote)).toBe(false);
  });
});

describe("canEditNote", () => {
  it("lets authors edit", () => {
    expect(canEditNote(viewer, { ...teamNote, ...alive })).toBe(true);
    expect(canEditNote(jan, { ...janNote, ...alive })).toBe(true);
  });
  it("refuses the owner on another's note", () => {
    expect(canEditNote(owner, { ...teamNote, ...alive })).toBe(false);
    expect(canEditNote(owner, { ...janNote, ...alive })).toBe(false);
  });
  it("refuses other guests", () => {
    expect(canEditNote(janOtherBrowser, { ...janNote, ...alive })).toBe(false);
    expect(canEditNote(piet, { ...janNote, ...alive })).toBe(false);
  });
  it("refuses deleted notes", () => {
    expect(canEditNote(viewer, { ...teamNote, ...deleted })).toBe(false);
    expect(canEditNote(jan, { ...janNote, ...deleted })).toBe(false);
  });
  it("refuses a user without access even as author", () => {
    expect(
      canEditNote(gone, { ...teamNote, authorUserId: "x", ...alive }),
    ).toBe(false);
  });
});

describe("canDeleteNote", () => {
  it("lets authors delete", () => {
    expect(canDeleteNote(viewer, { ...teamNote, ...alive })).toBe(true);
    expect(canDeleteNote(jan, { ...janNote, ...alive })).toBe(true);
  });
  it("lets the owner delete anyone's note", () => {
    expect(canDeleteNote(owner, { ...teamNote, ...alive })).toBe(true);
    expect(canDeleteNote(owner, { ...janNote, ...alive })).toBe(true);
  });
  it("refuses viewers and uploaders on another's note", () => {
    expect(canDeleteNote(viewer, { ...janNote, ...alive })).toBe(false);
    expect(canDeleteNote(uploader, { ...teamNote, ...alive })).toBe(false);
  });
  it("refuses other guests", () => {
    expect(canDeleteNote(piet, { ...janNote, ...alive })).toBe(false);
    expect(canDeleteNote(janVerified, { ...janNote, ...alive })).toBe(false);
  });
  it("refuses an already deleted note, even for the owner", () => {
    expect(canDeleteNote(owner, { ...teamNote, ...deleted })).toBe(false);
    expect(canDeleteNote(jan, { ...janNote, ...deleted })).toBe(false);
  });
  it("refuses a user without access", () => {
    expect(
      canDeleteNote(gone, { ...teamNote, authorUserId: "x", ...alive }),
    ).toBe(false);
  });
});

describe("canResolveThread", () => {
  it("lets the thread starter resolve, guest too", () => {
    expect(canResolveThread(jan, janNote)).toBe(true);
    expect(canResolveThread(viewer, teamNote)).toBe(true);
  });
  it.each([
    ["owner", owner],
    ["viewer", viewer],
    ["uploader", uploader],
  ])("lets %s resolve a guest thread", (_n, actor) => {
    expect(canResolveThread(actor, janNote)).toBe(true);
  });
  it("refuses a user without access", () => {
    expect(canResolveThread(gone, janNote)).toBe(false);
    expect(canResolveThread(gone, { ...teamNote, authorUserId: "x" })).toBe(
      false,
    );
  });
  it("refuses another guest", () => {
    expect(canResolveThread(piet, janNote)).toBe(false);
    expect(canResolveThread(janOtherBrowser, janNote)).toBe(false);
    expect(canResolveThread(jan, teamNote)).toBe(false);
  });
});
