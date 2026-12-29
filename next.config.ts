import type { NextConfig } from "next";
import { HTML_LIMITED_BOT_UA_RE } from "next/dist/shared/lib/router/utils/html-bots";

const nextConfig: NextConfig = {
  // Vercel names the public address at build time; set NEXT_PUBLIC_SITE_URL to use another one.
  env: {
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : ""),
    // Addresses ending in the team's name ask for a Vercel login: <project>-<9 characters>-<team>.vercel.app
    NEXT_PUBLIC_VERCEL_TEAM: /-[a-z0-9]{9}-(.+)\.vercel\.app$/.exec(process.env.VERCEL_URL ?? "")?.[1] ?? "",
  },
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Next's own list plus the chat apps people here use: they read a link's picture only from <head>.
  htmlLimitedBots: new RegExp(`${HTML_LIMITED_BOT_UA_RE.source}|Viber|Telegram|Signal|Line/|imo\\/|CFNetwork|Darwin|Snapchat|Instagram`, "i"),
  async rewrites() {
    // Invitations opened before this picture was renamed (and still open, or saved offline) ask for the old name.
    return [
      { source: "/everafter/gate/couple-stone.webp", destination: "/everafter/gate/couple-portrait.webp" },
      // Chats that kept an earlier link's picture address.
      { source: "/everafter/gate/link-:to(you|both|family|none).jpg", destination: "/everafter/gate/card-si-:to.jpg" },
    ];
  },
  async headers() {
    return [
      {
        // The service worker must always be revalidated so updates reach users.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
