import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { cookies } from "next/headers";
import { TooltipLayer } from "@/components/tooltip-layer";
import { parseTheme, THEME_COOKIE, type Theme } from "@/lib/theme";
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

const BAR_COLOR = { light: "#ffffff", dark: "#09090b" };

export async function generateViewport(): Promise<Viewport> {
  const theme = await readTheme();
  if (theme !== "system") return { themeColor: BAR_COLOR[theme] };
  return {
    themeColor: [
      { media: "(prefers-color-scheme: light)", color: BAR_COLOR.light },
      { media: "(prefers-color-scheme: dark)", color: BAR_COLOR.dark },
    ],
  };
}

async function readTheme(): Promise<Theme> {
  return parseTheme((await cookies()).get(THEME_COOKIE)?.value);
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const theme = await readTheme();
  return (
    <html
      lang="en"
      data-theme={theme === "system" ? undefined : theme}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <TooltipLayer />
      </body>
    </html>
  );
}
