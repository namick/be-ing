#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

function git(args) {
  return execFileSync("git", args, {
    cwd: process.cwd(),
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
}

function parseWorktrees(output) {
  const worktrees = [];
  let current = null;

  for (const line of output.split("\n")) {
    if (line.startsWith("worktree ")) {
      current = { path: line.slice("worktree ".length) };
      worktrees.push(current);
    }
  }

  return worktrees;
}

function main() {
  let repoRoot;
  let worktrees;

  try {
    repoRoot = git(["rev-parse", "--show-toplevel"]);
    worktrees = parseWorktrees(git(["worktree", "list", "--porcelain"]));
  } catch {
    return;
  }

  const currentEnv = path.join(repoRoot, ".env.local");
  try {
    fs.lstatSync(currentEnv);
    return;
  } catch (error) {
    if (error?.code !== "ENOENT") {
      throw error;
    }
  }

  const source = worktrees
    .map((worktree) => path.join(worktree.path, ".env.local"))
    .find((envPath) => envPath !== currentEnv && fs.existsSync(envPath));

  if (!source) {
    console.log(
      "No .env.local found in another worktree. Create one from .env.local.example or run `pnpm convex dev`.",
    );
    return;
  }

  fs.symlinkSync(source, currentEnv);
  console.log(`Linked .env.local -> ${source}`);
}

main();
