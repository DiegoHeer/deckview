import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { TooltipLayer } from "@/components/tooltip-layer";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export function generateMetadata(): Metadata {
  return {
    metadataBase: appUrl(),
    title: { default: "DeckView", template: "%s · DeckView" },
    description: "Show and share decks.",
  };
}

// Read at request time: APP_URL is a runtime setting, not known at build.
function appUrl(): URL | undefined {
  try {
    return new URL(process.env.APP_URL ?? "");
  } catch {
    return undefined;
  }
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <TooltipLayer />
      </body>
    </html>
  );
}
