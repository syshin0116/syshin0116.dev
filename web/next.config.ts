import type { NextConfig } from "next";
import { withBotId } from "botid/next/config";

const nextConfig: NextConfig = {
  agentRules: false,
  experimental: { agentUpgrade: false },
  poweredByHeader: false,
  serverExternalPackages: [
    "@beoe/rehype-graphviz",
    "@beoe/rehype-d2",
    "@beoe/rehype-code-hook",
    "@beoe/rehype-code-hook-img",
    "@hpcc-js/wasm",
    "@node-rs/xxhash",
  ],
  async headers() {
    return [
      {
        // An SVG opened directly is a document on this origin, so its scripts must not run.
        source: "/content/:path(.*\\.svg)",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox",
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      // Former route handlers, now static files. Feeds and other sites still link to the media.
      { source: "/blog/api/content/:path*", destination: "/content/:path*", permanent: true },
      { source: "/blog/api/search", destination: "/search.json", permanent: false },
      { source: "/blog/api/graph", destination: "/graph.json", permanent: false },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'www.google.com',
        pathname: '/s2/favicons**',
      },
    ],
  },
};

export default withBotId(nextConfig);
