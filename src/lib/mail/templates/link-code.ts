import { CODE_TTL_MS } from "@/lib/code-timing";
import { type RenderedEmail, renderEmail } from "./layout";

export function linkCodeEmail(input: {
  deckTitle: string;
  code: string;
  appUrl: string;
}): RenderedEmail {
  const minutes = CODE_TTL_MS / 60_000;
  return renderEmail(`${input.code} is your code for “${input.deckTitle}”`, {
    heading: `Your code for “${input.deckTitle}”`,
    paragraphs: ["Enter this code on the page you opened to view the deck."],
    code: input.code,
    note: `The code works for ${minutes} minutes. Did you not ask for it? Then you can ignore this email.`,
    footer:
      "You got this because someone asked for a code with this email to view a deck on DeckView.",
    appUrl: input.appUrl,
  });
}
