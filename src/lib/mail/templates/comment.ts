import { type RenderedEmail, renderEmail } from "./layout";

const EXCERPT_MAX = 200;

function cut(text: string): string {
  const chars = Array.from(text);
  if (chars.length <= EXCERPT_MAX) return text;
  return `${chars.slice(0, EXCERPT_MAX).join("")}…`;
}

export function commentEmail(input: {
  deckTitle: string;
  who: string;
  excerpt: string;
  url: string;
}): RenderedEmail {
  const subject = `New comments on “${input.deckTitle}”`;
  return renderEmail(subject, {
    heading: subject,
    paragraphs: [
      `${input.who} wrote: “${cut(input.excerpt)}”`,
      "Open the deck to see all comments.",
    ],
    button: { label: "Open the comment", url: input.url },
    footer: "You get at most one comment email per deck every 15 minutes.",
    appUrl: new URL(input.url).origin,
  });
}
