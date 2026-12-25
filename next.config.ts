import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The repository root owns AGENTS.md. Keep Next.js from generating a second
  // agent guide or upgrade reminders inside this project folder.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
