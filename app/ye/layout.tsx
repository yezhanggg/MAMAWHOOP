import type { Metadata } from "next";

const icon =
  "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='8' fill='%230d100f'/><circle cx='16' cy='16' r='9' fill='none' stroke='%2300c47f' stroke-width='4' stroke-linecap='round' stroke-dasharray='40 57' transform='rotate(-90 16 16)'/></svg>";

export const metadata: Metadata = {
  title: "Body Log",
  description: "Recovery, strain and sleep",
  icons: { icon },
  appleWebApp: { capable: true, title: "Body Log", statusBarStyle: "black" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
