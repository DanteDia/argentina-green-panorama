import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // a call's instructions (PDF) are uploaded through a server action; Vercel caps request bodies at 4.5 MB
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  // sharp's native libvips is loaded by the dynamic linker, so the trace misses it: the MCP route died on Vercel with
  // "libvips-cpp.so... cannot open shared object file". Ship it with the routes that use sharp (MCP images, PDF, dossier).
  // The path names our sharp's libvips (Next carries its own older copy) and linux-x64: revisit if Vercel moves to arm64.
  outputFileTracingIncludes: { "/api/arte/{mcp,formato,dossier}/**": ["./node_modules/@img/sharp-libvips-linux-x64/**/*"] },
  async headers() {
    return [
      {
        source: "/event/:slug/embed",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors *" },
          { key: "X-Robots-Tag", value: "noindex" },
        ],
      },
      {
        source: "/panorama/embed",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors *" },
          { key: "X-Robots-Tag", value: "noindex" },
        ],
      },
    ];
  },
};

export default nextConfig;
