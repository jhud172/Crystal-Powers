import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "../src/styles/index.css";

export const metadata: Metadata = {
  title: "Crystal Powers | Websites, apps & digital experiences",
  description: "Independent design and development by James. Websites, apps and bespoke systems.",
  icons: { icon: "/favicon.svg", apple: "/branding/liquid-icon-180.png" },
  manifest: "/site.webmanifest",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#060816" };

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en-GB">
      <body data-theme="clean">{children}</body>
    </html>
  );
}
