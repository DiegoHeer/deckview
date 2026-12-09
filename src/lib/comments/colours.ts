export const COMMENT_COLOURS: readonly string[] = [
  "#2563eb",
  "#db2777",
  "#047857",
  "#b45309",
  "#7c3aed",
  "#0e7490",
  "#dc2626",
  "#4d7c0f",
];

type Author = {
  id: string;
  parentId: string | null;
  authorUserId: string | null;
  authorEmail: string | null;
};

type Writer = { userId: string } | { email: string };

// One key per person, shared by posted notes and the draft being written.
function writerKey(writer: Writer): string {
  if ("userId" in writer) return `u:${writer.userId}`;
  return `e:${writer.email.toLowerCase()}`;
}

export function personKey(note: Author): string {
  if (note.authorUserId) return writerKey({ userId: note.authorUserId });
  if (note.authorEmail) return writerKey({ email: note.authorEmail });
  return `n:${note.parentId ?? note.id}`;
}

function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) {
    hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  }
  return hash;
}

export function colourFor(key: string): string {
  return COMMENT_COLOURS[fnv1a(key) % COMMENT_COLOURS.length];
}

// The colour a writer's next note will get, for the draft they are drawing.
export function writerColour(writer: Writer): string {
  return colourFor(writerKey(writer));
}
