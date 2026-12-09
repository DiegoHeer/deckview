export type RenderedEmail = { subject: string; text: string; html: string };

// The mail worker attaches the logo PNG under this content id.
export const LOGO_CID = "logo@deckview";

type EmailContent = {
  heading: string;
  paragraphs: string[];
  button: { label: string; url: string };
  footer: string;
  appUrl: string;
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

// Mail clients drop <style> blocks, SVG and flexbox: tables and inline styles only.
const FONT = "-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const TABLE = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';

function logo(): string {
  return `<tr><td align="center" style="padding:0 0 20px">
<img src="cid:${LOGO_CID}" width="40" height="40" alt="" style="display:block;border:0">
<div style="padding-top:8px;font-size:15px;font-weight:600">DeckView</div>
</td></tr>`;
}

function card({ heading, paragraphs, button }: EmailContent): string {
  const url = escapeHtml(button.url);
  const body = paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#3f3f46">${escapeHtml(p)}</p>`,
    )
    .join("\n");
  return `<tr><td style="background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;padding:36px 40px;text-align:center">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;font-weight:600">${escapeHtml(heading)}</h1>
${body}
<table ${TABLE} align="center" style="margin:8px auto 0"><tr><td style="border-radius:8px;background:#09090b">
<a href="${url}" style="display:inline-block;padding:12px 28px;border-radius:8px;color:#ffffff;font-size:15px;font-weight:500;text-decoration:none">${escapeHtml(button.label)}</a>
</td></tr></table>
<p style="margin:28px 0 0;padding-top:16px;border-top:1px solid #e4e4e7;font-size:13px;line-height:1.5;color:#6b6b74">Button not working? Paste this link in your browser:<br><a href="${url}" style="color:#2563eb;word-break:break-all">${url}</a></p>
</td></tr>`;
}

function footer({ footer, appUrl }: EmailContent): string {
  const host = new URL(appUrl).host;
  return `<tr><td align="center" style="padding:20px 8px 0;font-size:12px;line-height:1.6;color:#6b6b74">${escapeHtml(footer)}<br>${escapeHtml(host)}</td></tr>`;
}

export function emailLayout(content: EmailContent): string {
  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f4f5">
<table ${TABLE} width="100%" style="background:#f4f4f5"><tr><td align="center" style="padding:32px 16px">
<table ${TABLE} width="100%" style="max-width:560px;font-family:${FONT};color:#09090b">
${logo()}
${card(content)}
${footer(content)}
</table>
</td></tr></table>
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
    `${content.footer}\n${new URL(content.appUrl).host}`,
  ].join("\n\n");
  return { subject, text, html: emailLayout(content) };
}
