#!/usr/bin/env npx tsx

/**
 * Repair dead definition-link anchors in already-processed chapters.
 *
 * Chapters processed before the annotation step moved into code (see
 * src/lib/ai/annotate-links.ts) had the model re-emit each section with
 * `[term](#anchor-id)` links inserted, and it got anchors wrong two ways:
 * dropping the `def-` prefix, and inventing occurrence numbers that were never
 * recorded. Either way the reader finds nothing in the chapter's content map,
 * so hovering the term does nothing — the term looks linked and is not.
 *
 * This script re-points every dead anchor at a real occurrence of the same
 * term. It reads nothing but the data already in Convex — no model calls.
 *
 * Usage:
 *   pnpm repair-anchors                      # dry run over every book
 *   pnpm repair-anchors --book ethics        # dry run, one book
 *   pnpm repair-anchors --book ethics --apply
 *   pnpm repair-anchors --apply --prod       # same repair, prod deployment
 *   pnpm repair-anchors --book ethics -v     # list every rewrite
 */

import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { repairAnchors, type AnchorRepair } from "./lib/repair-anchors";
import { resolveConvexTarget, confirmProd } from "./lib/convex-target";

const argv = process.argv;
const APPLY = argv.includes("--apply");
const VERBOSE = argv.includes("--verbose") || argv.includes("-v");

function flagValue(name: string): string | undefined {
  const i = argv.indexOf(name);
  return i !== -1 ? argv[i + 1] : undefined;
}

const bookFilter = flagValue("--book");
const chapterFilter = flagValue("--chapter");

// Targets dev by default; pass --prod to write to the prod deployment.
const target = resolveConvexTarget(argv);
const client = new ConvexHttpClient(target.url);

type Totals = Record<AnchorRepair["reason"], number>;

function emptyTotals(): Totals {
  return {
    "missing-prefix": 0,
    "same-section": 0,
    "nearest-section": 0,
    unlinked: 0,
  };
}

async function main() {
  if (APPLY) await confirmProd(target, argv);

  console.log(
    `Repairing definition anchors on ${target.isProd ? "PROD" : "dev"}: ${target.url}`,
  );
  console.log(APPLY ? "Mode: APPLY (writes)\n" : "Mode: dry run (no writes)\n");

  const books = await client.query(api.books.listAll, {});
  const selected = bookFilter
    ? books.filter((b) => b.slug === bookFilter)
    : books;

  if (selected.length === 0) {
    console.error(
      bookFilter
        ? `No book with slug "${bookFilter}".`
        : "No books in this deployment.",
    );
    process.exit(1);
  }

  const totals = emptyTotals();
  let chaptersScanned = 0;
  let chaptersRepaired = 0;
  let sectionsPatched = 0;
  let deadBefore = 0;
  let deadAfter = 0;

  for (const book of selected) {
    const chapters = await client.query(api.sync.getChapters, {
      bookId: book._id,
    });
    const chapterList = chapterFilter
      ? chapters.filter((c) => c.slug === chapterFilter)
      : chapters;

    let bookHeaderPrinted = false;

    for (const chapter of chapterList) {
      chaptersScanned++;
      const { sections, occurrences } = await client.query(
        api.sync.getChapterData,
        { chapterId: chapter._id },
      );

      const before = sections.map((s) => ({
        sectionKey: s.sectionKey,
        markdownContent: s.markdownContent ?? "",
      }));

      const { sections: repaired, repairs, changedSectionKeys } = repairAnchors(
        before,
        occurrences.map((o) => ({
          sectionKey: o.sectionKey,
          anchorId: o.anchorId,
        })),
      );

      // Count dead anchors the way the reader sees them — against the chapter's
      // content map — so the summary proves the repair actually landed.
      const resolvable = new Set<string>(occurrences.map((o) => o.anchorId));
      for (const s of sections) resolvable.add(s.sectionKey);
      deadBefore += countDeadAnchors(before, resolvable);
      deadAfter += countDeadAnchors(repaired, resolvable);

      if (repairs.length === 0) continue;

      chaptersRepaired++;
      for (const repair of repairs) totals[repair.reason]++;

      if (!bookHeaderPrinted) {
        console.log(`\n${book.title}  (${book.slug})`);
        bookHeaderPrinted = true;
      }
      const counts = summarize(repairs);
      console.log(
        `  ${chapter.slug}: ${repairs.length} dead anchor(s) in ${changedSectionKeys.length} section(s) — ${counts}`,
      );

      if (VERBOSE) {
        for (const repair of repairs) {
          const to = repair.to === null ? "(unlinked)" : `#${repair.to}`;
          console.log(
            `      ${repair.sectionKey}: [${repair.linkText}] #${repair.from} -> ${to}`,
          );
        }
      }

      if (APPLY) {
        const changed = new Set(changedSectionKeys);
        const result = await client.mutation(api.repair.patchSectionMarkdown, {
          chapterId: chapter._id as Id<"chapters">,
          sections: repaired.filter((s) => changed.has(s.sectionKey)),
        });
        sectionsPatched += result.patched;
        if (result.skipped.length > 0) {
          console.warn(
            `      WARNING: ${result.skipped.length} section(s) not found: ${result.skipped.join(", ")}`,
          );
        }
      }
    }
  }

  const totalRepairs = Object.values(totals).reduce((a, b) => a + b, 0);

  console.log(`\n${"─".repeat(60)}`);
  console.log(`Chapters scanned:  ${chaptersScanned}`);
  console.log(`Chapters affected: ${chaptersRepaired}`);
  console.log(`Dead anchors:      ${deadBefore} -> ${deadAfter}`);
  console.log(`  dropped def- prefix restored:      ${totals["missing-prefix"]}`);
  console.log(`  re-pointed within the section:     ${totals["same-section"]}`);
  console.log(`  re-pointed to nearest section:     ${totals["nearest-section"]}`);
  console.log(`  unlinked (term never recorded):    ${totals.unlinked}`);

  if (deadAfter > 0) {
    console.error(
      `\nERROR: ${deadAfter} anchor(s) still resolve to nothing after repair.`,
    );
    process.exitCode = 1;
  }

  if (APPLY) {
    console.log(`\nSections patched: ${sectionsPatched}`);
  } else if (totalRepairs > 0) {
    console.log("\nDry run — nothing written. Re-run with --apply to fix.");
  }
}

/** Fragment links whose target is in neither the occurrence set nor a section key. */
function countDeadAnchors(
  sections: Array<{ markdownContent: string }>,
  resolvable: Set<string>,
): number {
  let dead = 0;
  for (const section of sections) {
    for (const match of section.markdownContent.matchAll(/\]\(#([^)\s]+)\)/g)) {
      if (!resolvable.has(match[1])) dead++;
    }
  }
  return dead;
}

/** "12 prefix, 3 same-section" — the reason breakdown for one chapter. */
function summarize(repairs: AnchorRepair[]): string {
  const counts = emptyTotals();
  for (const repair of repairs) counts[repair.reason]++;
  return Object.entries(counts)
    .filter(([, n]) => n > 0)
    .map(([reason, n]) => `${n} ${reason}`)
    .join(", ");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
