import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Thumbnails de Reels vêm do CDN do Instagram.
    remotePatterns: [
      { protocol: "https", hostname: "**.cdninstagram.com" },
      { protocol: "https", hostname: "**.fbcdn.net" },
    ],
  },
};

export default nextConfig;
