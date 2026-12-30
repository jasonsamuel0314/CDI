import type { NextConfig } from "next";

const OLD_HOST = "trips.troop61stonypointny.com";
const NEW_HOST = "app.troop61stonypointny.com";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    // Leaders upload a camp's schedule PDF (up to 4 MB) through a server action.
    serverActions: { bodySizeLimit: "4.5mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    return [
      // The site moved from trips. to app. Links already shared (Scoutbook messages, QR codes,
      // emails) keep working. The cron, the main page's upcoming list and calendar feeds that
      // phones already subscribe to keep answering on the old name: not every calendar app
      // follows a redirect.
      {
        source: "/:path((?!api/|calendar/[^/]+/feed\\.ics$).*)",
        has: [{ type: "host", value: OLD_HOST }],
        destination: `https://${NEW_HOST}/:path`,
        permanent: true,
      },
      // Old short links: /e/ trips, /f/ fees, /c/ a family's camp page.
      { source: "/e/:path*", destination: "/trip/:path*", permanent: true },
      { source: "/f/:path*", destination: "/fee/:path*", permanent: true },
      { source: "/c/:path*", destination: "/camp/:path*", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        // Families' private camp pages: never cached or indexed.
        source: "/camp/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
