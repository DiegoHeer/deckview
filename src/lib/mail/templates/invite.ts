import { type RenderedEmail, renderEmail } from "./layout";

export function inviteEmail(input: {
  inviterName: string;
  signInUrl: string;
  appUrl: string;
}): RenderedEmail {
  const subject = `${input.inviterName} invited you to DeckView`;
  return renderEmail(subject, {
    heading: subject,
    paragraphs: [
      "Sign in with your work account to see the decks shared with you.",
    ],
    button: { label: "Sign in", url: input.signInUrl },
    footer: `You got this because ${input.inviterName} invited you to DeckView.`,
    appUrl: input.appUrl,
  });
}
