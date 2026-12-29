import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";
const devTunnelOrigins = [
  "*.ngrok-free.app",
  "*.ngrok-free.dev",
  "*.ngrok.io",
  "*.ngrok.app",
  "*.trycloudflare.com",
  "*.loca.lt",
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  allowedDevOrigins: devTunnelOrigins,
  experimental: {
    optimizePackageImports: ["lucide-react"],
    ...(isDev ? { serverActions: { allowedOrigins: devTunnelOrigins } } : {}),
  },
};

export default nextConfig;
