import type { NextConfig } from "next";

// Every path except API routes, build assets and files with an extension.
const PAGE_PATHS = "/((?!api/|_next/|.*\\.).*)";

const nextConfig: NextConfig = {
  // Standalone server output — produces .next/standalone for Node.js hosting
  // (e.g. Hostinger Node.js app). Run `node .next/standalone/server.js`.
  output: "standalone",

  // External thumbnails (Pexels) are rendered with plain <img>, so we disable
  // the Image Optimizer to avoid a `sharp` dependency on the host.
  images: { unoptimized: true },

  // Next marks static pages as cacheable for a year. The Hostinger CDN obeys and
  // keeps old HTML after a deploy, pointing at JS and CSS that no longer exist.
  async headers() {
    return [
      {
        source: PAGE_PATHS,
        headers: [{ key: "Cache-Control", value: "private, no-cache, max-age=0, must-revalidate" }],
      },
    ];
  },

  async redirects() {
    return [
      { source: "/privacy", destination: "/privacy-policy", permanent: true },
      { source: "/recordings", destination: "/#library", permanent: false },
      { source: "/community", destination: "/?from=shared#library", permanent: false },
    ];
  },
};

export default nextConfig;
