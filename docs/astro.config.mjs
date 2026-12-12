import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import rehypeRelativeMarkdownLinks from "astro-rehype-relative-markdown-links";
import starlightLinksValidator from "starlight-links-validator";

// Served from GitHub Pages at https://diegoheer.github.io/deckview/.
const base = "/deckview";

// Pages link to each other as relative .md files, so the links also work on GitHub.
export default defineConfig({
  site: "https://diegoheer.github.io",
  base,
  markdown: {
    rehypePlugins: [[rehypeRelativeMarkdownLinks, { collectionBase: false, base }]],
  },
  integrations: [
    starlight({
      title: "DeckView",
      social: [
        { icon: "github", label: "GitHub", href: "https://github.com/DiegoHeer/deckview" },
      ],
      customCss: ["@fontsource-variable/geist", "@fontsource-variable/geist-mono", "./src/styles/docs.css"],
      components: {
        ThemeProvider: "./src/components/docs/ThemeProvider.astro",
        ThemeSelect: "./src/components/docs/ThemeSelect.astro",
      },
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
