import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets a production build run alongside `npm run dev` without sharing .next
  distDir: process.env.NEXT_DIST_DIR || ".next",
  webpack: (config, { isServer }) => {
    if (!isServer) {
      // transformers.js only needs these for its Node.js backend; stub them
      // out of the client bundle.
      config.resolve.alias["sharp$"] = false;
      config.resolve.alias["onnxruntime-node$"] = false;
    }
    return config;
  },
};

export default nextConfig;
