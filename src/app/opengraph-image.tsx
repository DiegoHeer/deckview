import { ImageResponse } from "next/og";

export const alt = "DeckView";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// One card for every page: a link preview never shows a deck's title.
export default function OpengraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 40,
        background: "#ffffff",
        color: "#09090b",
        fontSize: 96,
        fontWeight: 600,
        letterSpacing: -3,
      }}
    >
      <svg width="200" height="200" viewBox="0 0 32 32" aria-hidden="true">
        <defs>
          <linearGradient id="f" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor="#09090b" />
            <stop offset=".55" stopColor="#1e40af" />
            <stop offset="1" stopColor="#3b6fe0" />
          </linearGradient>
        </defs>
        <rect x="9" y="8.5" width="14" height="10" rx="2.4" fill="#d4d4d8" />
        <rect x="6.5" y="10.8" width="19" height="12" rx="2.7" fill="#60a5fa" />
        <rect x="4" y="13" width="24" height="14" rx="3" fill="url(#f)" />
      </svg>
      DeckView
    </div>,
    size,
  );
}
