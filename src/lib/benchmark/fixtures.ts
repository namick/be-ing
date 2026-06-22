/**
 * Curated, version-controlled benchmark fixtures.
 *
 * These are small, self-contained inputs that do NOT require a real chapter from
 * the database — they let us benchmark prompt quality (especially definition
 * quality) deterministically and compare models over time.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * STABILITY CONTRACT: fixture `id`s are PERMANENT. Benchmark results are keyed by
 * fixtureId across runs and over time (see api.benchmarks.getFixtureHistory), so
 * renaming or repurposing an id silently breaks historical comparisons. To change
 * what a fixture tests, add a NEW fixture with a new id instead of editing one.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Each fixture's `vars` must exactly match the {placeholder} names in its
 * prompt's template (see src/lib/ai/prompts.ts):
 *   - generate-global-definition → { term }
 *   - identify-and-define        → { authorShortName, sectionContent }
 *   - split-into-sections        → { bookTitle, author, structureType, rawText }
 */

export type Fixture = {
  /** Permanent, stable id — never change or reuse. */
  id: string;
  /** Logical grouping for `runSuite` (e.g. "definitions", "structure"). */
  suite: string;
  /** The prompt id this fixture exercises (matches a PromptDefinition.id). */
  promptId: string;
  /** Human-readable label for the UI / CLI output. */
  label: string;
  /** Template variables — keys must match the prompt template's placeholders. */
  vars: Record<string, string>;
};

export const FIXTURES: Fixture[] = [
  // ── Definition quality (no chapter needed) ────────────────────────────────
  // generate-global-definition only interpolates {term}. The in-context
  // sentence each term came from is recorded in the label for human reference.
  {
    id: "def-contingent-v1",
    suite: "definitions",
    promptId: "generate-global-definition",
    label:
      'Global def: "contingent" (from "the contingent is always contingent on something else")',
    vars: { term: "contingent" },
  },
  {
    id: "def-givenness-v1",
    suite: "definitions",
    promptId: "generate-global-definition",
    label:
      'Global def: "givenness" (from "children are open to the givenness of the world")',
    vars: { term: "givenness" },
  },
  {
    id: "def-thaumazein-v1",
    suite: "definitions",
    promptId: "generate-global-definition",
    label:
      'Global def: "thaumazein" (from "philosophy begins in thaumazein, a wonder at being")',
    vars: { term: "thaumazein" },
  },

  // identify-and-define over a short, self-contained passage. The template
  // needs {authorShortName} and {sectionContent} (the same format the batched
  // production pipeline builds: "[sectionKey]:\n<content>").
  {
    id: "iad-hart-wonder-v1",
    suite: "definitions",
    promptId: "identify-and-define",
    label: "Identify & define: short Hart passage on wonder & contingency",
    vars: {
      authorShortName: "Hart",
      sectionContent: [
        "[wonder-and-contingency]:",
        "There is a primordial wonder that lies at the origin of all genuine",
        "philosophical reflection — not curiosity about how things work, but",
        "astonishment that there is anything at all. Every contingent being,",
        "precisely because it need not have existed, points beyond itself to the",
        "unconditioned ground of its own existence. The givenness of the world is",
        "not something we can take for granted; it is a gratuitous gift.",
      ].join("\n"),
    },
  },

  // ── Structure detection / section splitting (no chapter needed) ───────────
  // split-into-sections needs {bookTitle}, {author}, {structureType}, {rawText}.
  {
    id: "split-aphorisms-v1",
    suite: "structure",
    promptId: "split-into-sections",
    label: "Split into sections: short multi-section aphoristic passage",
    vars: {
      bookTitle: "Aphorisms on Being",
      author: "Anon",
      structureType: "aphorisms",
      rawText: [
        "1. The Will to Truth, which is to tempt us to many a hazardous",
        "enterprise, the famous Truthfulness of which philosophers have hitherto",
        "spoken with respect, what questions has this Will to Truth not laid",
        "before us!",
        "",
        "2. Granted that we want the truth: why not rather untruth? And",
        "uncertainty? Even ignorance? The problem of the value of truth presented",
        "itself before us — or was it we who presented ourselves before the",
        "problem?",
        "",
        "3. Suppose we want truth: why not rather untruth? The will to deception",
        "may be more fundamental than the will to truth, and life itself may",
        "depend upon perspective and appearance.",
      ].join("\n"),
    },
  },
];

const BY_ID = new Map(FIXTURES.map((f) => [f.id, f]));

export function getFixture(id: string): Fixture | undefined {
  return BY_ID.get(id);
}

export function listSuites(): string[] {
  return Array.from(new Set(FIXTURES.map((f) => f.suite)));
}

export function fixturesInSuite(suite: string): Fixture[] {
  return FIXTURES.filter((f) => f.suite === suite);
}
