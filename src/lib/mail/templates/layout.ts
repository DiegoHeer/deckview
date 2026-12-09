export type RenderedEmail = { subject: string; text: string; html: string };

// The mail worker attaches the logo PNG under this content id.
export const LOGO_CID = "logo@deckview";

type EmailContent = {
  heading: string;
  paragraphs: string[];
  footer: string;
  appUrl: string;
} & (
  | { button: { label: string; url: string } }
  | { code: string; note: string }
);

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

function card(content: EmailContent): string {
  const body = content.paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#3f3f46">${escapeHtml(p)}</p>`,
    )
    .join("\n");
  return `<tr><td style="background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;padding:36px 40px;text-align:center">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;font-weight:600">${escapeHtml(content.heading)}</h1>
${body}
${action(content)}
${divider(content)}
</td></tr>`;
}

function action(content: EmailContent): string {
  const cell =
    "button" in content
      ? `<td style="border-radius:8px;background:#09090b">
<a href="${escapeHtml(content.button.url)}" style="display:inline-block;padding:12px 28px;border-radius:8px;color:#ffffff;font-size:15px;font-weight:500;text-decoration:none">${escapeHtml(content.button.label)}</a>
</td>`
      : `<td style="border-radius:8px;background:#f4f4f5;border:1px solid #e4e4e7;padding:14px 24px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:32px;font-weight:600;letter-spacing:8px;color:#09090b">${escapeHtml(content.code)}</td>`;
  return `<table ${TABLE} align="center" style="margin:8px auto 0"><tr>${cell}</tr></table>`;
}

function divider(content: EmailContent): string {
  const line =
    "button" in content
      ? fallbackLink(content.button.url)
      : escapeHtml(content.note);
  return `<p style="margin:28px 0 0;padding-top:16px;border-top:1px solid #e4e4e7;font-size:13px;line-height:1.5;color:#6b6b74">${line}</p>`;
}

function fallbackLink(rawUrl: string): string {
  const url = escapeHtml(rawUrl);
  return `Button not working? Paste this link in your browser:<br><a href="${url}" style="color:#2563eb;word-break:break-all">${url}</a>`;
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
    actionText(content),
    `${content.footer}\n${new URL(content.appUrl).host}`,
  ].join("\n\n");
  return { subject, text, html: emailLayout(content) };
}

function actionText(content: EmailContent): string {
  return "button" in content
    ? `${content.button.label}: ${content.button.url}`
    : `Your code: ${content.code}\n\n${content.note}`;
}
