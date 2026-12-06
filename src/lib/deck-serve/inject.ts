export function injectNavScript(html: string, src: string): string {
  const tag = `<script src="${src}"></script>`;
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
