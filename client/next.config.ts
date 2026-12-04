import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  output: "standalone",
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Accept-CH",
            value: "Sec-CH-UA-Mobile, Sec-CH-UA-Platform, Sec-CH-UA-Model",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
