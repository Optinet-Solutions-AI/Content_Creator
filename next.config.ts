import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // These ship native binaries and must be loaded from node_modules, not bundled.
  serverExternalPackages: ["ffmpeg-static", "sharp", "@sparticuz/chromium", "puppeteer-core"],
  outputFileTracingIncludes: {
    "/api/**": ["./node_modules/ffmpeg-static/ffmpeg*", "./src/assets/fonts/**"],
    // The headless browser used to read websites ships as compressed files read at run time.
    "/api/brand/read": ["./node_modules/@sparticuz/chromium/bin/**"],
  },
  experimental: {
    // Reference videos are uploaded through the app.
    proxyClientMaxBodySize: "200mb",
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
