import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { readFileSync } from "node:fs";
import path from "node:path";
import { brotliDecompressSync } from "node:zlib";
import manifest from "./public/data/manifest.json";
import type { SearchShard } from "./src/lib/types";

const withNextIntl = createNextIntlPlugin();

// The server only needs first-page chunks. Keep the remaining offline catalog
// on the static CDN instead of duplicating it into the server function.
const bootstrapChunks = new Set(manifest.collections.flatMap((collection) => {
  const index = JSON.parse(brotliDecompressSync(readFileSync(
    path.join(process.cwd(), "public", collection.index),
  )).toString()) as SearchShard;
  return index.icons.slice(0, 128).flatMap((icon) =>
    typeof icon[3] === "number" ? [collection.svgChunks[icon[3]]] : [],
  );
}));

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Build only this independent project. Icon packs remain outside the JS graph.
  outputFileTracingRoot: process.cwd(),
  outputFileTracingExcludes: {
    "/": [
      "./public/data/text/**/*",
      "./public/icons/**/*",
      ...manifest.collections.flatMap((collection) => collection.svgChunks
        .filter((url) => !bootstrapChunks.has(url))
        .map((url) => `./public${url}`)),
    ],
  },
  async headers() {
    return [
      {
        source: "/data/json/:path*",
        headers: [
          { key: "Content-Type", value: "application/json" },
          { key: "Content-Encoding", value: "br" },
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/data/text/:path*",
        headers: [
          { key: "Content-Type", value: "text/plain; charset=utf-8" },
          { key: "Content-Encoding", value: "br" },
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/data/manifest.json",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
        ],
      },
      {
        source: "/icons/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
        ],
      },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
          },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
