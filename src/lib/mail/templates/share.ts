import { type RenderedEmail, renderEmail } from "./layout";

export function shareEmail(input: {
  sharerName: string;
  deckTitle: string;
  url: string;
  invited: boolean;
  appUrl: string;
}): RenderedEmail {
  const subject = `${input.sharerName} shared “${input.deckTitle}” with you`;
  return renderEmail(subject, {
    heading: subject,
    paragraphs: [
      input.invited
        ? "Sign in with your work account to open it."
        : "You can open it in DeckView now.",
    ],
    button: input.invited
      ? { label: "Sign in", url: input.url }
      : { label: "Open the deck", url: input.url },
    footer: `You got this because ${input.sharerName} shared a deck with you on DeckView.`,
    appUrl: input.appUrl,
  });
}
