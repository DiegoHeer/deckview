import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Loaded from node_modules at run time: pdf.js checks uploaded PDFs.
  serverExternalPackages: ["pdfjs-dist"],
  // With a proxy, Next keeps only the first 10 MB of a body unless raised.
  // Must stay above the 25 MB upload limit plus the multipart overhead.
  experimental: { proxyClientMaxBodySize: "26mb" },
  // Old bookmarks: the Users page moved into Settings.
  async redirects() {
    return [
      { source: "/users", destination: "/settings/users", permanent: false },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
