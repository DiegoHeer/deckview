import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  attachPhone,
  attachScreen,
  claimPairCode,
  createRoom,
  dropPairCodes,
  endRoom,
  newPairCode,
  phoneDeck,
  type RemoteEvent,
  reportSlide,
  resetRemoteHub,
  roomDeck,
  type SlideState,
  sendNav,
} from "./hub";

const T = 1_000_000;
const SLIDE: SlideState = {
  version: 1,
  index: 3,
  count: 12,
  key: "3",
  notes: null,
};

function collector() {
  const events: RemoteEvent[] = [];
  return { events, sink: (e: RemoteEvent) => events.push(e) };
}

function room(ip = "1.1.1.1", now = T) {
  const created = createRoom("deck-1", ip, now);
  if (!created) throw new Error("no room");
  return created;
}

function paired(userId = "u1") {
  const r = room();
  const screen = collector();
  attachScreen(r.roomId, r.screenKey, screen.sink);
  const claim = claimPairCode(r.pairCode, userId, () => true, T);
  if (!claim) throw new Error("no claim");
  return { ...r, screen, phoneKey: claim.phoneKey };
}

beforeEach(() => resetRemoteHub());
afterEach(() => vi.useRealTimers());

describe("remote hub", () => {
  it("creates a room with three different 128-bit values", () => {
    const r = room();
    const values = [r.roomId, r.screenKey, r.pairCode];
    expect(new Set(values).size).toBe(3);
    for (const v of values) {
      expect(Buffer.from(v, "base64url")).toHaveLength(16);
    }
  });

  it("pairs a phone and tells the screen", () => {
    const r = room();
    const screen = collector();
    attachScreen(r.roomId, r.screenKey, screen.sink);
    const claim = claimPairCode(r.pairCode, "u1", () => true, T);
    expect(claim).toMatchObject({ roomId: r.roomId, deckId: "deck-1" });
    expect(screen.events).toContainEqual({ type: "paired" });
  });

  it("refuses a claim without deck access", () => {
    const r = room();
    expect(claimPairCode(r.pairCode, "u1", () => false, T)).toBeNull();
    expect(claimPairCode(r.pairCode, "u2", () => true, T)).not.toBeNull();
  });

  it("gives the same phone key when the same user claims again", () => {
    const r = room();
    const first = claimPairCode(r.pairCode, "u1", () => true, T);
    const again = claimPairCode(r.pairCode, "u1", () => true, T + 1000);
    expect(again?.phoneKey).toBe(first?.phoneKey);
  });

  it("refuses a used code for another user", () => {
    const r = room();
    claimPairCode(r.pairCode, "u1", () => true, T);
    expect(claimPairCode(r.pairCode, "u2", () => true, T)).toBeNull();
  });

  it("expires an unused code after 5 minutes", () => {
    const r = room();
    const late = T + 5 * 60_000 + 1;
    expect(claimPairCode(r.pairCode, "u1", () => true, late)).toBeNull();
  });

  it("hands over to a new phone", () => {
    const p = paired("u1");
    const oldPhone = collector();
    attachPhone(p.roomId, p.phoneKey, "u1", oldPhone.sink);
    const code = newPairCode(p.roomId, p.screenKey, T);
    expect(code).not.toBeNull();
    expect(claimPairCode(code ?? "", "u2", () => true, T)).not.toBeNull();
    expect(oldPhone.events).toContainEqual({ type: "ended" });
    expect(sendNav(p.roomId, p.phoneKey, "u1", "next")).toBe(false);
  });

  it("drops an unused code when the screen closes its dialog", () => {
    const p = paired("u1");
    const code = newPairCode(p.roomId, p.screenKey, T) ?? "";
    expect(dropPairCodes(p.roomId, p.phoneKey)).toBe(false);
    expect(dropPairCodes(p.roomId, p.screenKey)).toBe(true);
    expect(claimPairCode(code, "u2", () => true, T)).toBeNull();
    expect(sendNav(p.roomId, p.phoneKey, "u1", "next")).toBe(true);
  });

  it("forwards nav to the screen", () => {
    const p = paired();
    expect(sendNav(p.roomId, p.phoneKey, "u1", "next")).toBe(true);
    expect(p.screen.events).toContainEqual({ type: "nav", dir: "next" });
  });

  it("forwards start and end to the screen", () => {
    const p = paired();
    expect(sendNav(p.roomId, p.phoneKey, "u1", "end")).toBe(true);
    expect(p.screen.events).toContainEqual({ type: "nav", dir: "end" });
  });

  it("rejects wrong keys and users", () => {
    const p = paired();
    expect(sendNav(p.roomId, p.screenKey, "u1", "next")).toBe(false);
    expect(sendNav(p.roomId, p.phoneKey, "u2", "next")).toBe(false);
    expect(sendNav("nope", p.phoneKey, "u1", "next")).toBe(false);
    expect(attachScreen(p.roomId, p.phoneKey, () => {})).toBeNull();
    expect(roomDeck(p.roomId, p.phoneKey)).toBeNull();
    expect(roomDeck(p.roomId, p.screenKey)).toBe("deck-1");
  });

  it("sends the last slide to a phone that attaches", () => {
    const p = paired();
    expect(reportSlide(p.roomId, p.screenKey, SLIDE)).toBe(true);
    const phone = collector();
    attachPhone(p.roomId, p.phoneKey, "u1", phone.sink);
    expect(phone.events[0]).toEqual({ type: "slide", slide: SLIDE });
  });

  it("ends a room for both sides", () => {
    const p = paired();
    const phone = collector();
    attachPhone(p.roomId, p.phoneKey, "u1", phone.sink);
    expect(endRoom(p.roomId, p.phoneKey)).toBe(false);
    expect(endRoom(p.roomId, p.screenKey)).toBe(true);
    expect(phone.events).toContainEqual({ type: "ended" });
    expect(p.screen.events).toContainEqual({ type: "ended" });
    expect(reportSlide(p.roomId, p.screenKey, SLIDE)).toBe(false);
  });

  it("tells the deck of a paired phone only to its user", () => {
    const p = paired();
    expect(phoneDeck(p.roomId, p.phoneKey, "u1")).toBe("deck-1");
    expect(phoneDeck(p.roomId, p.phoneKey, "u2")).toBeNull();
    expect(phoneDeck(p.roomId, p.screenKey, "u1")).toBeNull();
  });

  it("frees a room nobody paired once its code expires", () => {
    const open = room("1.1.1.1", T);
    attachScreen(open.roomId, open.screenKey, () => {});
    const kept = paired();
    room("2.2.2.2", T + 5 * 60_000 + 1);
    expect(roomDeck(open.roomId, open.screenKey)).toBeNull();
    expect(roomDeck(kept.roomId, kept.screenKey)).toBe("deck-1");
  });

  it("ends a room 15 seconds after its screen left", () => {
    vi.useFakeTimers();
    const r = room();
    const detach = attachScreen(r.roomId, r.screenKey, () => {});
    const claim = claimPairCode(r.pairCode, "u1", () => true, T);
    const phone = collector();
    attachPhone(r.roomId, claim?.phoneKey ?? "", "u1", phone.sink);
    detach?.();
    vi.advanceTimersByTime(15_000);
    expect(phone.events).toContainEqual({ type: "ended" });
  });

  it("keeps a room when the screen comes back in time", () => {
    vi.useFakeTimers();
    const r = room();
    const detach = attachScreen(r.roomId, r.screenKey, () => {});
    const claim = claimPairCode(r.pairCode, "u1", () => true, T);
    const phone = collector();
    attachPhone(r.roomId, claim?.phoneKey ?? "", "u1", phone.sink);
    detach?.();
    vi.advanceTimersByTime(5_000);
    attachScreen(r.roomId, r.screenKey, () => {});
    vi.advanceTimersByTime(15_000);
    expect(phone.events).not.toContainEqual({ type: "ended" });
  });

  it("sweeps a room whose screen never attached", () => {
    const first = room("1.1.1.1", T);
    room("2.2.2.2", T + 10 * 60_000 + 1);
    expect(attachScreen(first.roomId, first.screenKey, () => {})).toBeNull();
  });

  it("caps rooms per IP and in total", () => {
    for (let i = 0; i < 5; i++) room("1.1.1.1");
    expect(createRoom("deck-1", "1.1.1.1", T)).toBeNull();
    resetRemoteHub();
    for (let i = 0; i < 200; i++) room(`10.0.${Math.floor(i / 5)}.${i % 5}`);
    expect(createRoom("deck-1", "9.9.9.9", T)).toBeNull();
  });
});
