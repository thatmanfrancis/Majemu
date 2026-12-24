import type { NextConfig } from "next";

const config: NextConfig = {
  // AVIF makes the 3D pictures about a third lighter than WebP. Browsers without it get WebP.
  images: { formats: ["image/avif", "image/webp"] },
};

export default config;
