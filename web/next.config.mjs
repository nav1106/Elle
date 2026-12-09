/** @type {import('next').NextConfig} */
const API = process.env.ELLE_API_URL || "http://127.0.0.1:8000";
const nextConfig = {
  reactStrictMode: true,
  // long contracts on a CPU-only machine can take well over the default 30 s
  experimental: { proxyTimeout: 180_000 },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API}/api/:path*` }];
  },
};
export default nextConfig;
