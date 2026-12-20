import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Troop 61 Events",
    short_name: "Troop 61",
    description: "Trip sign-ups and payments for Troop 61, Stony Point, NY",
    start_url: "/leader",
    display: "standalone",
    background_color: "#FFFFFF",
    theme_color: "#003F87",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
