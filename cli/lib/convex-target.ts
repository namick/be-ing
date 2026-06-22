/**
 * Shared Convex deployment targeting for the local CLIs.
 *
 * By default a CLI writes to the dev deployment (NEXT_PUBLIC_CONVEX_URL).
 * Pass `--prod` to target the production deployment (PROD_CONVEX_URL) instead —
 * the models still run locally, but the data goes straight to production. This
 * mirrors the guard in cli/sync-to-prod.ts and adds an interactive confirmation
 * so prod is never a silent default.
 *
 * Usage in a CLI:
 *   const target = resolveConvexTarget(process.argv);
 *   const client = new ConvexHttpClient(target.url);
 *   // ...then, before doing any work:
 *   await confirmProd(target, process.argv);
 */

import * as readline from "node:readline";

export type ConvexTarget = { url: string; isProd: boolean };

/**
 * Resolve which Convex deployment to use. Reads `--prod` from argv (position-
 * independent). Exits with a clear message if the required URL is missing or if
 * prod and dev resolve to the same deployment.
 */
export function resolveConvexTarget(argv: string[]): ConvexTarget {
  const isProd = argv.includes("--prod");
  const devUrl = process.env.NEXT_PUBLIC_CONVEX_URL;

  if (!isProd) {
    if (!devUrl) {
      console.error("Missing NEXT_PUBLIC_CONVEX_URL environment variable.");
      console.error("Set it in .env.local or export it before running this script.");
      process.exit(1);
    }
    return { url: devUrl, isProd: false };
  }

  const prodUrl = process.env.PROD_CONVEX_URL;
  if (!prodUrl) {
    console.error(
      "Missing PROD_CONVEX_URL in environment.\n" +
        "Add it to .env.local: PROD_CONVEX_URL=https://your-prod-deployment.convex.cloud",
    );
    process.exit(1);
  }
  if (prodUrl === devUrl) {
    console.error(
      "PROD_CONVEX_URL and NEXT_PUBLIC_CONVEX_URL are the same — aborting.",
    );
    process.exit(1);
  }
  return { url: prodUrl, isProd: true };
}

/**
 * If targeting prod, print a loud warning and require an interactive
 * confirmation (type `prod`) before continuing. No-op for dev. Pass `--yes`
 * (or `-y`) to skip the prompt for non-interactive runs.
 */
export async function confirmProd(
  target: ConvexTarget,
  argv: string[],
): Promise<void> {
  if (!target.isProd) return;

  console.warn(
    "\n⚠  PRODUCTION TARGET\n" +
      `   Writing to PROD Convex: ${target.url}\n` +
      "   Models run locally; data goes straight to production (no dev safety net).\n",
  );

  if (argv.includes("--yes") || argv.includes("-y")) {
    console.warn("   --yes given — proceeding without prompt.\n");
    return;
  }

  if (!process.stdin.isTTY) {
    console.error(
      "   Refusing to write to prod without a TTY confirmation (pass --yes to override).",
    );
    process.exit(1);
  }

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  const answer = await new Promise<string>((resolve) =>
    rl.question("   Type 'prod' to continue: ", resolve),
  );
  rl.close();

  if (answer.trim() !== "prod") {
    console.error("   Aborted.");
    process.exit(1);
  }
}
