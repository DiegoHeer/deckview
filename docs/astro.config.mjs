import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import rehypeRelativeMarkdownLinks from "astro-rehype-relative-markdown-links";
import starlightLinksValidator from "starlight-links-validator";
import { languageTitle } from "./src/expressive-code/language-title.mjs";

// Served from GitHub Pages at https://diegoheer.github.io/deckview/.
const base = "/deckview";

// Pages link to each other as relative .md files, so the links also work on GitHub.
export default defineConfig({
  site: "https://diegoheer.github.io",
  base,
  // Keep the addresses of renamed and moved pages working.
  redirects: {
    "/use/views": `${base}/use/analytics/`,
    "/sign-in/oidc": `${base}/getting-started/oidc/`,
    "/self-hosting/reverse-proxy": `${base}/getting-started/reverse-proxy/`,
    "/self-hosting/email": `${base}/server/email/`,
    "/self-hosting/backup-and-upgrade": `${base}/server/backup-and-upgrade/`,
    "/self-hosting/logs-and-troubleshooting": `${base}/server/logs-and-troubleshooting/`,
  },
  markdown: {
    rehypePlugins: [[rehypeRelativeMarkdownLinks, { collectionBase: false, base }]],
  },
  integrations: [
    starlight({
      title: "DeckView",
      customCss: ["@fontsource-variable/geist", "@fontsource-variable/geist-mono", "./src/styles/docs.css"],
      expressiveCode: {
        plugins: [languageTitle()],
        styleOverrides: {
          borderRadius: "12px",
          borderColor: "var(--bd)",
          codeBackground: "var(--sf)",
          codeFontFamily: "var(--sl-font-mono)",
          uiFontFamily: "var(--sl-font-mono)",
          uiFontSize: "12px",
          frames: {
            shadowColor: "transparent",
            frameBoxShadowCssValue: "none",
            editorTabBarBackground: "var(--sf)",
            editorTabBarBorderBottomColor: "var(--bd)",
            editorActiveTabForeground: "var(--mu)",
            editorActiveTabBorderColor: "transparent",
            editorActiveTabIndicatorTopColor: "transparent",
            editorActiveTabIndicatorBottomColor: "transparent",
            terminalTitlebarBackground: "var(--sf)",
            terminalTitlebarForeground: "var(--mu)",
            terminalTitlebarBorderBottomColor: "var(--bd)",
            inlineButtonBackground: "var(--sf)",
            inlineButtonForeground: "var(--mu)",
            inlineButtonBorder: "var(--bd)",
            inlineButtonBorderOpacity: "1",
            inlineButtonBackgroundIdleOpacity: "1",
          },
        },
      },
      components: {
        Header: "./src/components/docs/Header.astro",
        MobileMenuToggle: "./src/components/docs/MobileMenuToggle.astro",
        PageTitle: "./src/components/docs/PageTitle.astro",
        ThemeProvider: "./src/components/docs/ThemeProvider.astro",
        ThemeSelect: "./src/components/docs/ThemeSelect.astro",
      },
      editLink: { baseUrl: "https://github.com/DiegoHeer/deckview/edit/main/docs/" },
      lastUpdated: true,
      plugins: [starlightLinksValidator()],
      sidebar: [
        { label: "Get started", items: [{ autogenerate: { directory: "getting-started" } }] },
        { label: "Sign-in guides", items: [{ autogenerate: { directory: "sign-in" } }] },
        { label: "Use DeckView", items: [{ autogenerate: { directory: "use" } }] },
        { label: "Run your server", items: [{ autogenerate: { directory: "server" } }] },
        { label: "Reference", items: [{ autogenerate: { directory: "reference" } }] },
        { label: "Contributing", items: [{ autogenerate: { directory: "contributing" } }] },
      ],
    }),
  ],
});
