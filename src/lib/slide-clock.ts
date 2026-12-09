export type ClockSlide = { key: string; index?: number; count?: number };
export type ClockPart = { version: number; slide: ClockSlide; ms: number };

// One unbroken stretch on one slide counts at most this long: a tab left
// open all night must not look like interest.
export const STRETCH_CAP_MS = 120_000;
export const HEARTBEAT_MS = 30_000;

// Counts time on the shown slide while the page is visible, and sends it in
// parts: on a slide change, on hide, and on each flush (heartbeat).
export function createSlideClock(
  send: (part: ClockPart) => void,
  now: () => number,
) {
  let slide: ClockSlide | null = null;
  let version = 0;
  let hidden = false;
  let since = 0;
  let stretchSent = 0;

  function sendPending() {
    const at = now();
    if (slide && !hidden) {
      const ms = Math.min(at - since, STRETCH_CAP_MS - stretchSent);
      if (ms > 0) {
        stretchSent += ms;
        send({ version, slide, ms });
      }
    }
    since = at;
  }

  function newStretch() {
    since = now();
    stretchSent = 0;
  }

  return {
    show(next: ClockSlide | null, nextVersion: number) {
      if (next && slide?.key === next.key && version === nextVersion) {
        slide = next;
        return;
      }
      sendPending();
      slide = next;
      version = nextVersion;
      newStretch();
    },
    hide() {
      sendPending();
      hidden = true;
    },
    unhide() {
      if (!hidden) return;
      hidden = false;
      newStretch();
    },
    flush: sendPending,
  };
}
