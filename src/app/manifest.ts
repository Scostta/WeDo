import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "WeDo",
    short_name: "WeDo",
    description: "Reparte las tareas de casa, la familia o un viaje.",
    lang: "es",
    start_url: "/tareas",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    theme_color: "#7435DC",
    background_color: "#F7F5FB",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
