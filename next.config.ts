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
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  experimental: {
    optimizePackageImports: ["lucide-react"],
    ...(isDev ? { serverActions: { allowedOrigins: devTunnelOrigins } } : {}),
  },
};

export default nextConfig;
