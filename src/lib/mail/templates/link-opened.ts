import { type RenderedEmail, renderEmail } from "./layout";

export const ALERT_GAP_MS = 15 * 60_000;

export function linkOpenedEmail(input: {
  deckTitle: string;
  linkName: string;
  viewerEmail: string | null;
  analyticsUrl: string;
  appUrl: string;
}): RenderedEmail {
  const who = input.viewerEmail ?? "Someone on a new device";
  const subject = `${who} opened “${input.deckTitle}”`;
  return renderEmail(subject, {
    heading: subject,
    paragraphs: [`Your link “${input.linkName}” was opened.`],
    button: { label: "See the analytics", url: input.analyticsUrl },
    footer: `You got this because you own this deck. You get at most one alert per link every ${ALERT_GAP_MS / 60_000} minutes.`,
    appUrl: input.appUrl,
  });
}
