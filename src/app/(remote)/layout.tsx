import type { Viewport } from "next";

// Always dark: a page that says so is left alone by browser dark-mode features.
export const viewport: Viewport = {
  themeColor: "#09090b",
  colorScheme: "dark",
};

// The phone remote fills the phone screen: no app header, no upload zone.
export default function RemoteLayout({ children }: LayoutProps<"/">) {
  return <div className="remote flex min-h-dvh flex-col">{children}</div>;
}
