import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone server output — produces .next/standalone for Node.js hosting
  // (e.g. Hostinger Node.js app). Run `node .next/standalone/server.js`.
  output: "standalone",

  // External thumbnails (Pexels/Pixabay) are rendered with plain <img>, so we
  // disable the Image Optimizer to avoid a `sharp` dependency on the host.
  images: { unoptimized: true },
};

export default nextConfig;
