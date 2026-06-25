import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // These packages spawn their own native CLI binaries and resolve them at
  // runtime via require.resolve() against the real node_modules tree. Bundling
  // them (Turbopack) rewrites that resolution and breaks binary lookup
  // ("Unable to locate Codex CLI binaries"), so keep them external on the
  // server and let Node require() them directly.
  serverExternalPackages: [
    "@openai/codex-sdk",
    "@openai/codex",
    "@anthropic-ai/claude-agent-sdk",
  ],
};

export default nextConfig;
