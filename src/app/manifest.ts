import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Charmora",
    short_name: "Charmora",
    description: "Every document has a voice. Listen to PDFs, e-books and documents, privately.",
    id: "/app",
    start_url: "/app/workspace",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#F7F3ED",
    theme_color: "#542B46",
    categories: ["books", "education", "productivity"],
    icons: [
      { src: "/pwa-icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa-icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa-icon/maskable", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Installed on Android, Charmora appears in the Share menu: share a link
    // (or some text) from any app and it opens ready to read.
    share_target: {
      action: "/app/workspace",
      method: "GET",
      enctype: "application/x-www-form-urlencoded",
      params: { title: "title", text: "text", url: "url" },
    },
    shortcuts: [
      { name: "Continue listening", url: "/app/workspace" },
      { name: "Library", url: "/app" },
      { name: "Free classics", url: "/app#classics" },
    ],
  };
}
