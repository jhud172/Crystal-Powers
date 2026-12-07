import { fileURLToPath } from "node:url";

const legacyPages = {
  "/home.html": "/",
  "/about.html": "/about",
  "/services.html": "/services",
  "/portfolio.html": "/portfolio",
  "/support.html": "/support",
  "/contact.html": "/contact",
};

/** @type {import("next").NextConfig} */
const config = {
  poweredByHeader: false,
  turbopack: { root: fileURLToPath(new URL("..", import.meta.url)) },
  typescript: { tsconfigPath: "tsconfig.next.json" },
  // Wait for publication checks before committing a 200 response for the document.
  htmlLimitedBots: /.*/,
  async redirects() {
    return Object.entries(legacyPages).map(([source, destination]) => ({
      source, destination, statusCode: 302,
    }));
  },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    }];
  },
};

export default config;
