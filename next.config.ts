import type { NextConfig } from "next";
import os from "node:os";

// Detect all active non-internal IPv4 addresses for LAN access
const detectedIps: string[] = [];
const ifaces = os.networkInterfaces();
for (const dev in ifaces) {
  for (const details of ifaces[dev] || []) {
    if (details.family === "IPv4" && !details.internal) {
      detectedIps.push(details.address);
    }
  }
}

const localOrigins = [
  ...detectedIps,
  ...detectedIps.map((ip) => `${ip}:3000`),
  ...detectedIps.map((ip) => `${ip}:3001`),
  "192.168.1.30",
  "192.168.1.30:3000",
  "192.168.1.30:3001",
  "192.168.0.103",
  "192.168.0.103:3000",
  "192.168.0.103:3001",
  "192.168.*.*",
  "10.*.*.*",
  "*.local",
  "localhost",
  "localhost:3000",
  "localhost:3001",
  "127.0.0.1",
  "127.0.0.1:3000",
  "127.0.0.1:3001",
  "*.trycloudflare.com",
  "trycloudflare.com",
  "*.workers.dev",
  "workers.dev",
  "*.vercel.app",
  "vercel.app",
];

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains; preload",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV !== "production" ? " 'unsafe-eval'" : ""}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data: https:",
      "connect-src 'self' https:",
      "worker-src 'self' blob:",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  distDir: process.env.UX02_QA_DIST_DIR || ".next",
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ["@prisma/client", ".prisma/client"],
  allowedDevOrigins: localOrigins,
  experimental: {
    serverActions: {
      allowedOrigins: localOrigins,
      bodySizeLimit: "15mb",
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      {
        source: "/sw.js",
        headers: [
          {
            key: "Content-Type",
            value: "application/javascript; charset=utf-8",
          },
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          {
            key: "Service-Worker-Allowed",
            value: "/",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
