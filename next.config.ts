import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets a production build run alongside `npm run dev` without sharing .next
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

export default nextConfig;
