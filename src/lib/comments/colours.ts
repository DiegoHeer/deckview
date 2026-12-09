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

export function personKey(note: Author): string {
  if (note.authorUserId) return `u:${note.authorUserId}`;
  if (note.authorEmail) return `e:${note.authorEmail.toLowerCase()}`;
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
export function writerColour(
  writer: { userId: string } | { email: string },
): string {
  return colourFor(
    personKey({
      id: "",
      parentId: null,
      authorUserId: "userId" in writer ? writer.userId : null,
      authorEmail: "email" in writer ? writer.email : null,
    }),
  );
}
