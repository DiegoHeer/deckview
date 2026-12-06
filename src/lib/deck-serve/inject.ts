export function injectNavScript(html: string, src: string): string {
  const tag = `<script src="${src}"></script>`;
  const at = html.toLowerCase().lastIndexOf("</body>");
  return at === -1 ? html + tag : html.slice(0, at) + tag + html.slice(at);
}
