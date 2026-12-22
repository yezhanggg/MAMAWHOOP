import type { Metadata, Viewport } from "next";
import "@fontsource-variable/bricolage-grotesque/opsz.css";
import "@fontsource-variable/martian-mono";
import "./bodylog.css";

/**
 * /ye is its own little app: its own name, icon and home-screen entry.
 * The manifest's start_url is /ye, so "Add to Home Screen" opens this page, not mom's.
 */
export const metadata: Metadata = {
  title: "Body Log",
  description: "Recovery, strain and sleep, drawn around one body",
  manifest: "/bodylog/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Body Log", statusBarStyle: "black" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#070908",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
