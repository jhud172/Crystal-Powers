const backendPort = process.env.CRYSTAL_PREVIEW_API_PORT ?? "18084";
if (!/^\d{1,5}$/.test(backendPort) || Number(backendPort) < 1024 || Number(backendPort) > 65535) {
  throw new Error("CRYSTAL_PREVIEW_API_PORT must be a local port between 1024 and 65535.");
}

/** @type {import("next").NextConfig} */
const config = {
  poweredByHeader: false,
  typescript: { tsconfigPath: "tsconfig.next.json" },
  async rewrites() {
    return {
      // Temporary loopback bridge while the API contracts move independently.
      beforeFiles: [{
        source: "/api/:path*",
        destination: `http://127.0.0.1:${backendPort}/api/:path*`,
      }],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default config;
