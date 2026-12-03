import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["10.2.0.2"],
  images: { unoptimized: true },
};

export default nextConfig;
