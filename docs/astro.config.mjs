import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import rehypeRelativeMarkdownLinks from "astro-rehype-relative-markdown-links";
import starlightLinksValidator from "starlight-links-validator";

// Pages link to each other as relative .md files, so the links also work on GitHub.
export default defineConfig({
  markdown: { rehypePlugins: [[rehypeRelativeMarkdownLinks, { collectionBase: false }]] },
  integrations: [
    starlight({
      title: "DeckView",
      social: [
        { icon: "github", label: "GitHub", href: "https://github.com/DiegoHeer/deckview" },
      ],
      editLink: { baseUrl: "https://github.com/DiegoHeer/deckview/edit/main/docs/" },
      lastUpdated: true,
      plugins: [starlightLinksValidator()],
      sidebar: [
        { label: "Get started", items: [{ autogenerate: { directory: "getting-started" } }] },
        { label: "Sign-in (SSO)", items: [{ autogenerate: { directory: "sign-in" } }] },
        { label: "Use DeckView", items: [{ autogenerate: { directory: "use" } }] },
        { label: "Self-hosting", items: [{ autogenerate: { directory: "self-hosting" } }] },
        { label: "Reference", items: [{ autogenerate: { directory: "reference" } }] },
        { label: "Contributing", items: [{ autogenerate: { directory: "contributing" } }] },
      ],
    }),
  ],
});
