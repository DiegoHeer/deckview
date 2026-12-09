// Pairs a screen with a signed-in phone. In memory: DeckView runs as one
// container, and a room only lives as long as the talk.
import { randomBytes, timingSafeEqual } from "node:crypto";
import type { NavDir } from "@/lib/nav-dir";

export type { NavDir };
export type SlideState = {
  version: number;
  index?: number;
  count?: number;
  key: string;
  notes: string | null;
};
export type RemoteEvent =
  | { type: "paired" }
  | { type: "nav"; dir: NavDir }
  | { type: "slide"; slide: SlideState }
  | { type: "ended" };
export type Sink = (event: RemoteEvent) => void;
export type NewRoom = { roomId: string; screenKey: string; pairCode: string };
export type Claim = { roomId: string; phoneKey: string; deckId: string };

export const CODE_TTL_MS = 5 * 60_000;
export const SCREEN_GRACE_MS = 15_000;
export const UNATTACHED_TTL_MS = 10 * 60_000;
export const MAX_ROOMS = 200;
export const MAX_ROOMS_PER_IP = 5;

type Room = {
  deckId: string;
  ip: string;
  screenKey: string;
  createdAt: number;
  phone: { userId: string; phoneKey: string } | null;
  slide: SlideState | null;
  screens: Set<Sink>;
  phones: Set<Sink>;
  grace: ReturnType<typeof setTimeout> | null;
};
type Code = { roomId: string; expiresAt: number; usedBy: string | null };
type Hub = { rooms: Map<string, Room>; codes: Map<string, Code> };

// On globalThis so every route bundle shares one hub, even if the bundler
// loads this module more than once.
const store = globalThis as typeof globalThis & { __deckviewRemote?: Hub };

function hub(): Hub {
  store.__deckviewRemote ??= { rooms: new Map(), codes: new Map() };
  return store.__deckviewRemote;
}

export function createRoom(
  deckId: string,
  ip: string,
  now = Date.now(),
): NewRoom | null {
  sweep(now);
  const rooms = [...hub().rooms.values()];
  if (rooms.length >= MAX_ROOMS) return null;
  if (rooms.filter((r) => r.ip === ip).length >= MAX_ROOMS_PER_IP) return null;

  const roomId = randomId();
  const screenKey = randomId();
  hub().rooms.set(roomId, {
    deckId,
    ip,
    screenKey,
    createdAt: now,
    phone: null,
    slide: null,
    screens: new Set(),
    phones: new Set(),
    grace: null,
  });
  return { roomId, screenKey, pairCode: issueCode(roomId, now) };
}

export function newPairCode(
  roomId: string,
  screenKey: string,
  now = Date.now(),
): string | null {
  if (!dropPairCodes(roomId, screenKey)) return null;
  return issueCode(roomId, now);
}

// The screen closed its QR dialog: nobody may pair with that code any more.
export function dropPairCodes(roomId: string, screenKey: string): boolean {
  if (!screenRoom(roomId, screenKey)) return false;
  for (const [code, entry] of hub().codes) {
    if (entry.roomId === roomId && entry.usedBy === null) {
      hub().codes.delete(code);
    }
  }
  return true;
}

export function claimPairCode(
  code: string,
  userId: string,
  canAccess: (deckId: string) => boolean,
  now = Date.now(),
): Claim | null {
  const entry = hub().codes.get(code);
  const room = entry && hub().rooms.get(entry.roomId);
  if (!entry || !room || !canAccess(room.deckId)) return null;

  if (entry.usedBy !== null) {
    // The phone reloads the page: give it the same remote again.
    if (entry.usedBy !== userId || room.phone?.userId !== userId) return null;
    return {
      roomId: entry.roomId,
      phoneKey: room.phone.phoneKey,
      deckId: room.deckId,
    };
  }
  if (now > entry.expiresAt) return null;

  for (const [other, e] of hub().codes) {
    if (e.roomId === entry.roomId && other !== code) hub().codes.delete(other);
  }
  entry.usedBy = userId;
  send(room.phones, { type: "ended" });
  room.phones.clear();
  room.phone = { userId, phoneKey: randomId() };
  send(room.screens, { type: "paired" });
  return {
    roomId: entry.roomId,
    phoneKey: room.phone.phoneKey,
    deckId: room.deckId,
  };
}

export function attachScreen(
  roomId: string,
  screenKey: string,
  sink: Sink,
): (() => void) | null {
  const room = screenRoom(roomId, screenKey);
  if (!room) return null;
  if (room.grace) clearTimeout(room.grace);
  room.grace = null;
  room.screens.add(sink);
  return () => {
    room.screens.delete(sink);
    if (room.screens.size > 0 || !hub().rooms.has(roomId)) return;
    room.grace = setTimeout(() => close(roomId), SCREEN_GRACE_MS);
    room.grace.unref?.();
  };
}

export function attachPhone(
  roomId: string,
  phoneKey: string,
  userId: string,
  sink: Sink,
): (() => void) | null {
  const room = phoneRoom(roomId, phoneKey, userId);
  if (!room) return null;
  room.phones.add(sink);
  if (room.slide) sink({ type: "slide", slide: room.slide });
  return () => room.phones.delete(sink);
}

export function roomDeck(roomId: string, screenKey: string): string | null {
  return screenRoom(roomId, screenKey)?.deckId ?? null;
}

export function reportSlide(
  roomId: string,
  screenKey: string,
  slide: SlideState,
): boolean {
  const room = screenRoom(roomId, screenKey);
  if (!room) return false;
  room.slide = slide;
  send(room.phones, { type: "slide", slide });
  return true;
}

export function sendNav(
  roomId: string,
  phoneKey: string,
  userId: string,
  dir: NavDir,
): boolean {
  const room = phoneRoom(roomId, phoneKey, userId);
  if (!room) return false;
  send(room.screens, { type: "nav", dir });
  return true;
}

// Only the screen ends a room: its route has no session, so a phone key alone
// must not be enough.
export function endRoom(roomId: string, screenKey: string): boolean {
  if (!screenRoom(roomId, screenKey)) return false;
  close(roomId);
  return true;
}

// The deck a paired phone drives, so its routes can check access again.
export function phoneDeck(
  roomId: string,
  phoneKey: string,
  userId: string,
): string | null {
  return phoneRoom(roomId, phoneKey, userId)?.deckId ?? null;
}

export function resetRemoteHub(): void {
  for (const room of hub().rooms.values()) {
    if (room.grace) clearTimeout(room.grace);
  }
  hub().rooms.clear();
  hub().codes.clear();
}

function close(roomId: string): void {
  const room = hub().rooms.get(roomId);
  if (!room) return;
  if (room.grace) clearTimeout(room.grace);
  hub().rooms.delete(roomId);
  for (const [code, entry] of hub().codes) {
    if (entry.roomId === roomId) hub().codes.delete(code);
  }
  send(room.screens, { type: "ended" });
  send(room.phones, { type: "ended" });
}

// Frees rooms nobody can pair any more, and rooms whose screen never opened
// its stream, so an open public page cannot hold a room for long. Runs on
// room creation, so no timer is left running at shutdown.
function sweep(now: number): void {
  for (const [code, entry] of hub().codes) {
    if (entry.usedBy === null && now > entry.expiresAt) {
      hub().codes.delete(code);
    }
  }
  const pairable = new Set([...hub().codes.values()].map((e) => e.roomId));
  for (const [roomId, room] of hub().rooms) {
    const unattached = room.screens.size === 0 && !room.grace;
    const stale = unattached && now - room.createdAt > UNATTACHED_TTL_MS;
    if (stale || (!room.phone && !pairable.has(roomId))) close(roomId);
  }
}

function screenRoom(roomId: string, screenKey: string): Room | null {
  const room = hub().rooms.get(roomId);
  return room && sameKey(screenKey, room.screenKey) ? room : null;
}

function phoneRoom(
  roomId: string,
  phoneKey: string,
  userId: string,
): Room | null {
  const room = hub().rooms.get(roomId);
  const phone = room?.phone;
  if (!room || !phone || phone.userId !== userId) return null;
  return sameKey(phoneKey, phone.phoneKey) ? room : null;
}

function issueCode(roomId: string, now: number): string {
  const code = randomId();
  hub().codes.set(code, { roomId, expiresAt: now + CODE_TTL_MS, usedBy: null });
  return code;
}

function send(sinks: Set<Sink>, event: RemoteEvent): void {
  for (const sink of sinks) sink(event);
}

function sameKey(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function randomId(): string {
  return randomBytes(16).toString("base64url");
}
