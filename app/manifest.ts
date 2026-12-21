import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "妈妈的健康",
    short_name: "健康",
    lang: "zh-CN",
    start_url: "/",
    display: "standalone",
    background_color: "#12161b",
    theme_color: "#12161b",
    icons: [
      { src: "/icon.png", sizes: "512x512", type: "image/png" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
