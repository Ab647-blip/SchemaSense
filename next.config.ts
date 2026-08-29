import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The generated AGENTS.md/CLAUDE.md files aren't part of this project.
  agentRules: false,
};

export default nextConfig;
