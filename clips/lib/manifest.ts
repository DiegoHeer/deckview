/** A stretch of a recording, in seconds from its start. */
export type Span = [start: number, end: number];

/** What the director page needs to play the three main-clip recordings together. */
export type MainManifest = {
  /** The address as the TV's browser bar shows it: "decks.example.com/s/<name>". */
  link: string;
  /** Already cut: its loading waits are gone. */
  laptop: { file: string };
  /** Times in seconds from the TV recording's start; startedAt on the shared clock (ms). */
  tv: {
    file: string;
    startedAt: number;
    full: number;
    key: number;
    qr: number;
    paired: number;
    next: number[];
  };
  phone: { file: string; startedAt: number; next: number[] };
  /** The remote's QR code, in TV video pixels. */
  qrBox: { x: number; y: number; w: number; h: number };
};

export const linkText = (address: string) =>
  address.replace(/^https?:\/\//, "");

/** The parts of a recording to keep: everything but the waits of at least minWait seconds. */
export function keepSegments(
  duration: number,
  waits: Span[],
  minWait = 0.6,
): Span[] {
  const keep: Span[] = [];
  let from = 0;
  for (const [start, end] of [...waits].sort((a, b) => a[0] - b[0])) {
    if (end - start < minWait) continue;
    if (start > from) keep.push([from, start]);
    from = end;
  }
  if (duration > from) keep.push([from, duration]);
  return keep;
}
