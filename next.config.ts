
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination:
          "https://smart-ac-dashboard-1.onrender.com/api/:path*",
      },
    ];
  },
};

export default nextConfig;
