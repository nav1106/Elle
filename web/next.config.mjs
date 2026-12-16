/** @type {import('next').NextConfig} */
const API = process.env.ELLE_API_URL || "http://127.0.0.1:8000";
const nextConfig = {
  reactStrictMode: true,
  // long contracts on a CPU-only machine can take well over the default 30 s
  experimental: { proxyTimeout: 180_000 },
  // Open agentic web: other sites and tools read these public agent files (spec §3.2–3.3).
  async headers() {
    const cors = [{ key: "Access-Control-Allow-Origin", value: "*" }];
    const files = ["/agent-manifest.json", "/elle_contracts.network.json", "/links.json", "/agent-mcp.json",
      "/.well-known/nsdeploy.json", "/.well-known/nsdeploy-agent.json"];
    return [
      ...files.map((source) => ({ source, headers: cors })),
      { source: "/runtime/sandbox-worker.js", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'" }] },
    ];
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API}/api/:path*` }];
  },
};
export default nextConfig;
