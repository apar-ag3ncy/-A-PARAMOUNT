import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Catalogue thumbnails opt into 68. Full-size photos keep the default of 75.
    qualities: [68, 75],
    // Sanity image CDN — used once product photography lands (Prompt B).
    remotePatterns: [{ protocol: "https", hostname: "cdn.sanity.io" }],
  },
};

export default nextConfig;
