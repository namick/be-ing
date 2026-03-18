#!/usr/bin/env npx tsx

import { ConvexHttpClient } from "convex/browser";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";

const CONVEX_URL = process.env.NEXT_PUBLIC_CONVEX_URL;
if (!CONVEX_URL) {
  console.error("Missing NEXT_PUBLIC_CONVEX_URL");
  process.exit(1);
}

const client = new ConvexHttpClient(CONVEX_URL);

const [command, ...args] = process.argv.slice(2);

async function main() {
  switch (command) {
    case "definition": {
      const slug = args[0];
      if (!slug) {
        console.error("Usage: lookup.ts definition <slug>");
        process.exit(1);
      }
      const result = await client.query(api.lookup.getGlobalDefinition, {
        slug,
      });
      if (!result) {
        console.log(`No global definition found for "${slug}"`);
        return;
      }
      console.log(`TERM: ${result.term}`);
      console.log(`SLUG: ${result.slug}`);
      console.log(`\nGLOBAL DEFINITION:\n${result.description}`);
      if (result.sepUrl) console.log(`\nSEP URL: ${result.sepUrl}`);
      if (result.bookDefinitions.length > 0) {
        console.log(
          `\nBOOK-LEVEL DEFINITIONS (${result.bookDefinitions.length}):`,
        );
        for (const bd of result.bookDefinitions) {
          console.log(`  "${bd.bookTitle}" by ${bd.bookAuthor}:`);
          console.log(`    ${bd.description}`);
        }
      }
      break;
    }

    case "book-terms": {
      const bookId = args[0];
      if (!bookId) {
        console.error("Usage: lookup.ts book-terms <bookId>");
        process.exit(1);
      }
      const terms = await client.query(api.lookup.getBookTerms, {
        bookId: bookId as Id<"books">,
      });
      if (terms.length === 0) {
        console.log("No terms found for this book.");
        return;
      }
      console.log(`TERMS FOR BOOK (${terms.length}):\n`);
      for (const t of terms) {
        const bookDefTag = t.hasBookDef ? " [has book-level def]" : "";
        console.log(
          `  ${t.term} (${t.slug}) — ${t.count} occurrence(s)${bookDefTag}`,
        );
      }
      break;
    }

    case "search": {
      const searchQuery = args.join(" ");
      if (!searchQuery) {
        console.error("Usage: lookup.ts search <query>");
        process.exit(1);
      }
      const results = await client.query(api.lookup.searchDefinitions, {
        searchQuery,
      });
      if (results.length === 0) {
        console.log(`No definitions found matching "${searchQuery}"`);
        return;
      }
      console.log(`SEARCH RESULTS (${results.length}):\n`);
      for (const r of results) {
        console.log(`  ${r.term} (${r.slug}): ${r.description}`);
      }
      break;
    }

    case "batch": {
      const slugs = args;
      if (slugs.length === 0) {
        console.error(
          "Usage: lookup.ts batch <slug1> <slug2> <slug3> ...",
        );
        process.exit(1);
      }
      const results = await client.query(
        api.lookup.batchGetGlobalDefinitions,
        { slugs },
      );
      for (let i = 0; i < slugs.length; i++) {
        const r = results[i];
        if (!r) {
          console.log(`\n[${slugs[i]}] — no global definition found`);
        } else {
          console.log(`\n[${r.slug}] ${r.term}`);
          console.log(r.description);
          if (r.sepUrl) console.log(`SEP: ${r.sepUrl}`);
        }
      }
      break;
    }

    case "stats": {
      const stats = await client.query(api.lookup.getStats, {});
      console.log("DEFINITION STATISTICS:");
      console.log(`  Global definitions: ${stats.totalGlobalDefinitions}`);
      console.log(`  Book-level definitions: ${stats.totalBookDefinitions}`);
      console.log(`  Books with definitions: ${stats.booksWithDefinitions}`);
      break;
    }

    default:
      console.log(`Usage: npx tsx cli/lib/lookup.ts <command> [args]

Commands:
  definition <slug>      Look up a global definition by slug
  batch <slug1> <slug2>  Look up multiple global definitions at once
  book-terms <bookId>    List all terms defined for a book
  search <query>         Search definitions by term name
  stats                  Show overall definition statistics`);
      process.exit(1);
  }
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
