import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "@fontsource/silkscreen/latin-400.css";
import "@fontsource/silkscreen/latin-700.css";
import "@fontsource-variable/source-serif-4/index.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Elle — every change, cited",
  description: "Compare two versions of a contract. Every change explained, every claim pointing at the exact sentence in both versions.",
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = { themeColor: "#16131f", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
