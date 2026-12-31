import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const nextConfig: NextConfig = {
  transpilePackages: ["@atbara/engineering"],
};

initOpenNextCloudflareForDev();

export default nextConfig;
