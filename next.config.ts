import type { NextConfig } from "next";

const config: NextConfig = {
  // AVIF makes the 3D pictures about a third lighter than WebP. Browsers without it get WebP.
  images: { formats: ["image/avif", "image/webp"] },
  // Keeps the pages of the app for half a minute, so that going back and forth between tabs is instant. Any change made in the app clears them.
  experimental: { staleTimes: { dynamic: 30 } },
};

export default config;
