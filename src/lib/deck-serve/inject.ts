export function injectNavScript(html: string, src: string): string {
  return beforeBodyEnd(html, `<script src="${src}"></script>`);
}

// Decks draw their own key hint over the slides; the viewer footer shows the keys instead.
export function injectViewerStyle(html: string): string {
  return beforeBodyEnd(html, "<style>#hint{display:none!important}</style>");
}

function beforeBodyEnd(html: string, tag: string): string {
  const at = html.toLowerCase().lastIndexOf("</body>");
  return at === -1 ? html + tag : html.slice(0, at) + tag + html.slice(at);
}

// Right after <head>, or first in the page; a page with its own <base> keeps it.
export function injectBase(html: string, href: string): string {
  if (/<base[\s>]/i.test(html)) return html;
  const tag = `<base href="${href}">`;
  const head = /<head(\s[^>]*)?>/i.exec(html);
  if (!head) return tag + html;
  const at = head.index + head[0].length;
  return html.slice(0, at) + tag + html.slice(at);
}
