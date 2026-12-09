export type RenderedEmail = { subject: string; text: string; html: string };

// The mail worker attaches the logo PNG under this content id.
export const LOGO_CID = "logo@deckview";

type EmailContent = {
  heading: string;
  paragraphs: string[];
  button: { label: string; url: string };
};

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);
}

export function emailLayout({ heading, paragraphs, button }: EmailContent) {
  const body = paragraphs
    .map((p) => `<p style="margin:0 0 16px">${escapeHtml(p)}</p>`)
    .join("");
  return `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f4f4f5;font-family:system-ui,sans-serif;color:#18181b">
<div style="max-width:480px;margin:0 auto;background:#fff;border-radius:12px;padding:32px">
<h1 style="margin:0 0 16px;font-size:20px">${escapeHtml(heading)}</h1>
${body}
<a href="${escapeHtml(button.url)}" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#18181b;color:#fff;text-decoration:none">${escapeHtml(button.label)}</a>
</div>
<p style="text-align:center;font-size:12px;color:#71717a">Sent by DeckView</p>
</body></html>`;
}

export function renderEmail(
  subject: string,
  content: EmailContent,
): RenderedEmail {
  const text = [
    content.heading,
    ...content.paragraphs,
    `${content.button.label}: ${content.button.url}`,
  ].join("\n\n");
  return { subject, text, html: emailLayout(content) };
}
