import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  attachPhone,
  attachScreen,
  CODE_TTL_MS,
  claimPairCode,
  createRoom,
  dropPairCodes,
  endRoom,
  newPairCode,
  type RemoteEvent,
  reportSlide,
  resetRemoteHub,
  roomGrant,
  type SlideState,
  sendNav,
} from "./hub";

const T = 1_000_000;
const GRANT = { linkId: "link-1", gate: "[]" };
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
  const created = createRoom("deck-1", GRANT, ip, now);
  if (!created) throw new Error("no room");
  return created;
}

function paired() {
  const r = room();
  const screen = collector();
  attachScreen(r.roomId, r.screenKey, screen.sink);
  const claim = claimPairCode(r.pairCode, null, T);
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
    const claim = claimPairCode(r.pairCode, null, T);
    expect(claim).toMatchObject({ roomId: r.roomId, deckId: "deck-1" });
    expect(screen.events).toContainEqual({ type: "paired" });
  });

  it("gives the same claim back to the paired phone's key", () => {
    const r = room();
    const first = claimPairCode(r.pairCode, null, T);
    const again = claimPairCode(r.pairCode, first?.phoneKey ?? "", T + 1000);
    expect(again).toEqual(first);
  });

  it("refuses a used code without the phone key", () => {
    const r = room();
    claimPairCode(r.pairCode, null, T);
    expect(claimPairCode(r.pairCode, null, T)).toBeNull();
    expect(claimPairCode(r.pairCode, "wrong-key", T)).toBeNull();
  });

  it("ignores a stored key on an unused code", () => {
    const fresh = room();
    const claim = claimPairCode(fresh.pairCode, "some-key", T);
    expect(claim?.phoneKey).toBeTruthy();
    expect(claim?.phoneKey).not.toBe("some-key");
    const expired = room("2.2.2.2");
    const late = T + CODE_TTL_MS + 1;
    expect(claimPairCode(expired.pairCode, "some-key", late)).toBeNull();
  });

  it("expires an unused code after 5 minutes", () => {
    const r = room();
    const late = T + 5 * 60_000 + 1;
    expect(claimPairCode(r.pairCode, null, late)).toBeNull();
  });

  it("hands over to a new phone", () => {
    const p = paired();
    const oldPhone = collector();
    attachPhone(p.roomId, p.phoneKey, oldPhone.sink);
    const code = newPairCode(p.roomId, p.screenKey, T);
    expect(code).not.toBeNull();
    expect(claimPairCode(code ?? "", null, T)).not.toBeNull();
    expect(oldPhone.events).toContainEqual({ type: "ended" });
    expect(sendNav(p.roomId, p.phoneKey, "next")).toBe(false);
  });

  it("drops an unused code when the screen closes its dialog", () => {
    const p = paired();
    const code = newPairCode(p.roomId, p.screenKey, T) ?? "";
    expect(dropPairCodes(p.roomId, p.phoneKey)).toBe(false);
    expect(dropPairCodes(p.roomId, p.screenKey)).toBe(true);
    expect(claimPairCode(code, null, T)).toBeNull();
    expect(sendNav(p.roomId, p.phoneKey, "next")).toBe(true);
  });

  it("forwards nav to the screen", () => {
    const p = paired();
    expect(sendNav(p.roomId, p.phoneKey, "next")).toBe(true);
    expect(p.screen.events).toContainEqual({ type: "nav", dir: "next" });
  });

  it("forwards start and end to the screen", () => {
    const p = paired();
    expect(sendNav(p.roomId, p.phoneKey, "end")).toBe(true);
    expect(p.screen.events).toContainEqual({ type: "nav", dir: "end" });
  });

  it("rejects wrong keys", () => {
    const p = paired();
    expect(sendNav(p.roomId, p.screenKey, "next")).toBe(false);
    expect(sendNav("nope", p.phoneKey, "next")).toBe(false);
    expect(attachPhone(p.roomId, p.screenKey, () => {})).toBeNull();
    expect(attachScreen(p.roomId, p.phoneKey, () => {})).toBeNull();
    expect(roomGrant(p.roomId, p.phoneKey)).toBeNull();
    expect(roomGrant(p.roomId, p.screenKey)).toEqual({
      deckId: "deck-1",
      grant: GRANT,
    });
  });

  it("sends the last slide to a phone that attaches", () => {
    const p = paired();
    expect(reportSlide(p.roomId, p.screenKey, SLIDE)).toBe(true);
    const phone = collector();
    attachPhone(p.roomId, p.phoneKey, phone.sink);
    expect(phone.events[0]).toEqual({ type: "slide", slide: SLIDE });
  });

  it("ends a room for both sides", () => {
    const p = paired();
    const phone = collector();
    attachPhone(p.roomId, p.phoneKey, phone.sink);
    expect(endRoom(p.roomId, p.phoneKey)).toBe(false);
    expect(endRoom(p.roomId, p.screenKey)).toBe(true);
    expect(phone.events).toContainEqual({ type: "ended" });
    expect(p.screen.events).toContainEqual({ type: "ended" });
    expect(reportSlide(p.roomId, p.screenKey, SLIDE)).toBe(false);
  });

  it("frees a room nobody paired once its code expires", () => {
    const open = room("1.1.1.1", T);
    attachScreen(open.roomId, open.screenKey, () => {});
    const kept = paired();
    room("2.2.2.2", T + 5 * 60_000 + 1);
    expect(roomGrant(open.roomId, open.screenKey)).toBeNull();
    expect(roomGrant(kept.roomId, kept.screenKey)?.deckId).toBe("deck-1");
  });

  it("ends a room 15 seconds after its screen left", () => {
    vi.useFakeTimers();
    const r = room();
    const detach = attachScreen(r.roomId, r.screenKey, () => {});
    const claim = claimPairCode(r.pairCode, null, T);
    const phone = collector();
    attachPhone(r.roomId, claim?.phoneKey ?? "", phone.sink);
    detach?.();
    vi.advanceTimersByTime(15_000);
    expect(phone.events).toContainEqual({ type: "ended" });
  });

  it("keeps a room when the screen comes back in time", () => {
    vi.useFakeTimers();
    const r = room();
    const detach = attachScreen(r.roomId, r.screenKey, () => {});
    const claim = claimPairCode(r.pairCode, null, T);
    const phone = collector();
    attachPhone(r.roomId, claim?.phoneKey ?? "", phone.sink);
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
    expect(createRoom("deck-1", GRANT, "1.1.1.1", T)).toBeNull();
    resetRemoteHub();
    for (let i = 0; i < 200; i++) room(`10.0.${Math.floor(i / 5)}.${i % 5}`);
    expect(createRoom("deck-1", GRANT, "9.9.9.9", T)).toBeNull();
  });
});
