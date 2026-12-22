import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "RefreeG",
    short_name: "RefreeG",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#faf9f6",
    theme_color: "#0b5d3b",
    icons: [
      { src: "/icons/push-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/push-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
