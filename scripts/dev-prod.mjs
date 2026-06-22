#!/usr/bin/env node
/**
 * Run the Next.js dev server locally but pointed at the PRODUCTION Convex
 * deployment. The app + LLM models run on your machine; reads/writes go to prod.
 *
 *   pnpm dev:prod
 *
 * It overrides NEXT_PUBLIC_CONVEX_URL (and derives the matching .site URL) to the
 * prod deployment. Next.js does not overwrite env vars already set in the
 * environment, so these win over .env.local.
 *
 * Prerequisites:
 *   - PROD_CONVEX_URL in .env.local (the prod *.convex.cloud URL).
 *   - Your functions must be deployed to prod (`npx convex deploy`) — the prod
 *     app runs whatever was last deployed, not your local convex/ code.
 *   - If prod uses a DIFFERENT Clerk instance than dev, set the prod Clerk keys
 *     too (this script does not touch Clerk).
 */

import { spawn } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createInterface } from "node:readline";

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadEnvFile(filePath) {
  if (!existsSync(filePath)) return;
  for (const line of readFileSync(filePath, "utf-8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnvFile(resolve(__dirname, "../.env.local"));

const prodUrl = process.env.PROD_CONVEX_URL;
const devUrl = process.env.NEXT_PUBLIC_CONVEX_URL;

if (!prodUrl) {
  console.error(
    "Missing PROD_CONVEX_URL in .env.local — cannot point the dev server at prod.",
  );
  process.exit(1);
}
if (prodUrl === devUrl) {
  console.error("PROD_CONVEX_URL and NEXT_PUBLIC_CONVEX_URL are the same — aborting.");
  process.exit(1);
}

const prodSiteUrl = prodUrl.replace(".convex.cloud", ".convex.site");

console.warn(
  "\n⚠  DEV SERVER → PRODUCTION CONVEX\n" +
    `   Convex:  ${prodUrl}\n` +
    `   Site:    ${prodSiteUrl}\n` +
    "   The local app reads/writes PRODUCTION data. Models still run locally.\n" +
    "   Make sure functions are deployed to prod (npx convex deploy).\n" +
    "   If prod uses different Clerk keys, set them before running.\n",
);

const rl = createInterface({ input: process.stdin, output: process.stdout });
rl.question("   Type 'prod' to start the dev server against prod: ", (answer) => {
  rl.close();
  if (answer.trim() !== "prod") {
    console.error("   Aborted.");
    process.exit(1);
  }
  const child = spawn("next", ["dev"], {
    stdio: "inherit",
    env: {
      ...process.env,
      NEXT_PUBLIC_CONVEX_URL: prodUrl,
      NEXT_PUBLIC_CONVEX_SITE_URL: prodSiteUrl,
    },
  });
  child.on("exit", (code) => process.exit(code ?? 0));
});
