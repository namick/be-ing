/**
 * Central registry of all AI prompts used in the CLI pipeline.
 * Both the AI providers and the admin UI import from here.
 *
 * Template variables use {variableName} syntax — they're replaced
 * at runtime by the provider before sending to Claude.
 */

export interface PromptDefinition {
  id: string;
  name: string;
  source: string;
  command: string;
  description: string;
  hasTools: boolean;
  maxTurns: number;
  template: string;
}

// ---------------------------------------------------------------------------
// Chapter Processing (pnpm process-chapter)
// ---------------------------------------------------------------------------

export const SPLIT_INTO_SECTIONS: PromptDefinition = {
  id: "split-into-sections",
  name: "Split Into Sections",
  source: "src/lib/ai/claude-provider.ts",
  command: "pnpm process-chapter",
  description:
    "Splits a chapter's raw text into logical reading sections with titles, descriptions, and definition links.",
  hasTools: false,
  maxTurns: 3,
  template: `You are processing a philosophy text for a two-pane reading platform. The left pane shows the text; the right pane shows contextual definitions when the reader scrolls to a section or clicks a linked word.

Split this text into logical reading sections at natural thematic breaks.

For each section, provide:
- sectionKey: a URL-friendly identifier (lowercase, hyphens, e.g., "wonder-intro"). Use descriptive, stable IDs — not numbers.
- title: a short descriptive title for the section
- description: a 1-2 sentence summary of the section's theme. This is shown as ambient context in the right pane when the reader scrolls to this section, so it should orient the reader to what the passage is about.
- markdownContent: the section's text with definition links added

DEFINITION LINKING RULES:
Link every word that meets this threshold: would an 8th grader understand this word in its philosophical sense?

What to link:
- Words with a specific philosophical meaning different from common usage (e.g., "gratuitous" means "without justification" in philosophy, not "excessive")
- Technical vocabulary from philosophy, theology, or metaphysics (e.g., "ontological," "contingency," "essence")
- Foreign phrases (e.g., "ad infinitum," "annicha")
- Names of philosophers or thinkers referenced in the text
- Words that are simply advanced vocabulary, even if not exclusively philosophical (e.g., "surfeit," "evanescent," "phantasmagoric")
- Compound philosophical phrases as their own linked terms (e.g., "ontological poverty" as a single link, separate from "ontological")

What NOT to link:
- Common words even if they have philosophical uses, unless the text is using them in a clearly technical way. Words like "reality," "truth," "experience," and "mystery" are generally clear enough in context.

CRITICAL: Link terms EVERY TIME they appear, not just the first occurrence. A reader should never have to remember a definition from earlier. Use [term](#def-slug) for the first occurrence and [term](#def-slug-N) for subsequent occurrences (e.g., def-ontological, def-ontological-2, def-ontological-3).

Grammatical variants get distinct IDs: def-contingency (noun), def-contingent (adjective).

Return ONLY a JSON array of sections in order. No other text.

TEXT:
{rawText}`,
};

export const IDENTIFY_TERMS: PromptDefinition = {
  id: "identify-terms",
  name: "Identify Terms",
  source: "src/lib/ai/claude-provider.ts",
  command: "pnpm process-chapter",
  description:
    "Identifies philosophical terms, proper nouns, and advanced vocabulary that need definitions across ALL occurrences. Flags non-standard usage.",
  hasTools: false,
  maxTurns: 3,
  template: `Identify philosophical terms, proper nouns, and advanced vocabulary in this text that need definitions. The goal is to make advanced philosophical writing accessible to someone without a philosophy background.

LINKING THRESHOLD: Would an 8th grader understand this word in its philosophical sense?

Include:
- Words with a specific philosophical meaning different from common usage (e.g., "gratuitous" in philosophy means "without justification," not "excessive")
- Technical vocabulary from philosophy, theology, or metaphysics (e.g., "ontological," "contingency," "essence")
- Foreign phrases (e.g., "ad infinitum," "annicha")
- Names of philosophers or thinkers referenced in the text
- Words that are simply advanced vocabulary, even if not exclusively philosophical (e.g., "surfeit," "evanescent," "phantasmagoric")

Do NOT include common words even if they have philosophical uses, unless the text uses them in a clearly technical way. Words like "reality," "truth," "experience," and "mystery" are generally clear enough in context.

IMPORTANT — Compound phrases and variants:
- Compound philosophical phrases should be separate terms from their root word (e.g., "ontological poverty" is a separate term from "ontological")
- Grammatical variants get distinct entries: "contingency" (noun) and "contingent" (adjective) are separate terms with separate slugs

For each unique term, provide:
- term: the word/phrase
- slug: URL-friendly version (e.g., "ontological-poverty", "contingency")
- occurrences: an array of EVERY place this term appears, each with:
  - sectionKey: which section this occurrence is in
  - surroundingContext: the specific sentence or phrase where it appears in that section
- nonStandardUsage: boolean — true if the author appears to use this term in a non-standard or specialized way that differs from its commonly understood modern meaning; false if the author uses it in the standard way

CRITICAL: Capture EVERY occurrence of each term across ALL sections, not just the first. Each occurrence is a fresh learning opportunity for the reader. A reader should never have to scroll backward to find where a word was first defined.

Return ONLY a JSON array. No other text.

TEXT:
{allContent}`,
};

export const GENERATE_DEFINITIONS: PromptDefinition = {
  id: "generate-definitions",
  name: "Generate Definitions (3-Layer)",
  source: "src/lib/ai/claude-provider.ts",
  command: "pnpm process-chapter",
  description:
    "Generates three layers of definitions: global (neutral, modern), book-level (author-specific), and in-context (passage-specific). Looks up existing definitions first via CLI tools.",
  hasTools: true,
  maxTurns: 10,
  template: `You are generating definitions for a philosophy reading platform with a two-pane layout: text on the left, contextual definitions on the right. The purpose is to make advanced philosophical writing accessible to someone without a philosophy background.

PEDAGOGICAL PHILOSOPHY:
Every technical term is linked — not just the first time it appears, but every time — because a reader should never have to remember a definition from earlier. Each occurrence gets its own unique contextual explanation so the reader can understand what the word means right here, in this specific sentence. Over time, encountering the same term defined in multiple contexts builds a deep, intuitive understanding — the way one learns vocabulary naturally, through repeated exposure in different settings.

STEP 1 — LOOK UP EXISTING DEFINITIONS:
Before generating definitions, you MUST look up each term to check if a global definition already exists. Use this command:

  npx tsx cli/lib/lookup.ts definition <slug>

For efficiency, you can look up multiple terms at once:
  npx tsx cli/lib/lookup.ts batch <slug1> <slug2> ...

For each term:
- If a global definition already exists, REUSE it exactly as-is for the "description" field. Do not modify it.
- If no global definition exists, generate a new one following the guidelines below.
- Always generate a new "bookDescription" (if the author's usage differs from standard) and new "inContext" per occurrence regardless.

You can also search for related terms:
  npx tsx cli/lib/lookup.ts search <query>

And check what terms have already been defined for this book:
  npx tsx cli/lib/lookup.ts book-terms {bookId}

STEP 2 — GENERATE THREE LAYERS:
The author is {authorName}. For each term, generate THREE layers of definition:

1. "description" (global definition, 100-200 words): Write a clear, modern, commonly-understood definition of this term as it is generally used in philosophy today. This should be what an educated person in 2026 would understand the term to mean. Write it so an 8th grader could understand it, but accurately enough that a college philosophy student would respect it. Do NOT bias this definition toward how any specific author uses the term. This is the general, widely-accepted meaning. The definition should be self-contained — a reader seeing only this entry should understand the term.

2. "bookDescription" (book-level definition, optional, 50-100 words): If this author uses this term in a way that differs meaningfully from the modern standard definition, write a brief explanation of how THIS AUTHOR uses the term in THIS BOOK. Start with "In this work, {authorName} uses [term] to mean..." If the author uses the term in the standard modern way, set this to null. Terms marked [NON-STANDARD USAGE] are likely candidates for a bookDescription.

3. "inContext" per occurrence (2-3 sentences, 50-100 words): For each occurrence where the term appears, write what the author means by this term IN THIS SPECIFIC PASSAGE. Start with "Here, {authorName}..."

WRITING GOOD inContext EXPLANATIONS:
- Restate the sentence the word appears in, but using simpler language
- Explain what the word contributes to the meaning of that specific sentence
- Don't just repeat the general definition — show how the word is being APPLIED here
- Each inContext must be unique to its specific passage, even for the same term

Good example:
"Here, Hart says we exist only because an enormous number of conditions continue to permit our existence — we live at the mercy of countless enabling factors (gravity, air, biology, time) and would instantly cease to be if any of them were withdrawn."

Bad example (too generic):
"Here, Hart uses sufferance to describe our existence. Sufferance means patient endurance."

ANCHOR ID CONVENTION:
- First occurrence: def-{{slug}} (e.g., def-ontological)
- Subsequent occurrences: def-{{slug}}-{{n}} (e.g., def-ontological-2, def-ontological-3)
- Compound phrases get their own IDs: def-ontological-poverty, def-ontological-indigence
- Grammatical variants get distinct IDs: def-contingency (noun), def-contingent (adjective)

Return your definitions as a JSON code block and nothing else:

\`\`\`json
[{{
  "term": "string",
  "slug": "string",
  "description": "global definition...",
  "bookDescription": "In this work, {authorName} uses..." or null,
  "type": "text",
  "occurrences": [{{ "sectionKey": "string", "inContext": "Here, {authorName}...", "anchorId": "def-{{slug}}" or "def-{{slug}}-{{n}}" for repeats }}]
}}]
\`\`\`

FULL SECTION CONTENT:
{sectionContext}

TERMS TO DEFINE (with all occurrences):
{termList}`,
};

export const SUGGEST_VIDEO_MATCHES: PromptDefinition = {
  id: "suggest-video-matches",
  name: "Suggest Video Matches",
  source: "src/lib/ai/claude-provider.ts",
  command: "pnpm process-chapter",
  description:
    "Matches ambient background videos to text sections based on thematic relevance and mood.",
  hasTools: false,
  maxTurns: 3,
  template: `Match ambient background videos to philosophical text sections based on thematic relevance and mood.

SECTIONS:
{sectionList}

AVAILABLE VIDEOS:
{videoList}

For each section, suggest the best matching video. Return ONLY a JSON array:
[{{ sectionKey: string, videoId: string, confidence: number (0-1), reasoning: string }}]

No other text.`,
};

// ---------------------------------------------------------------------------
// Import Pipeline (pnpm import-book)
// ---------------------------------------------------------------------------

export const DETECT_STRUCTURE: PromptDefinition = {
  id: "detect-structure",
  name: "Detect Work Structure",
  source: "cli/lib/structure-detector.ts",
  command: "pnpm import-book",
  description:
    "Classifies the structure type of a philosophical text (chapters, dialogues, aphorisms, etc.) and recommends whether parser splits need improvement.",
  hasTools: false,
  maxTurns: 3,
  template: `You are a specialist in the structure of philosophical texts. Given the opening of a work and the chapter titles extracted by an automated parser, classify the work's structure.

OPENING TEXT (first ~2000 characters):
{opening}

CHAPTERS FOUND BY PARSER ({count} total):
{chapterList}

Classify this work using exactly one of these structure types:
- "chapters" — standard numbered or titled chapters
- "books" — divided into Books (common in ancient/early modern philosophy)
- "dialogues" — Platonic-style dialogues or conversational structure
- "letters" — epistolary works (e.g., Seneca's Letters, Descartes' correspondence)
- "meditations" — numbered meditations or reflections (e.g., Marcus Aurelius, Descartes)
- "aphorisms" — short numbered aphoristic sections (e.g., Nietzsche, Wittgenstein's Tractatus fragments)
- "propositions" — axiomatic/propositional structure (e.g., Spinoza's Ethics, Wittgenstein's Tractatus)
- "continuous" — a single continuous text with no clear divisions

Return ONLY a JSON object with these fields:
{{
  "structureType": "<one of the types above>",
  "divisionLabel": "<UI label, e.g. 'Chapter', 'Book', 'Letter', 'Meditation', 'Part'>",
  "confidence": <number 0-1>,
  "reasoning": "<brief explanation of your classification>",
  "suggestedRestructure": <true if the parser's chapter splits look wrong or if it failed to find any>
}}

No other text.`,
};

export const RESTRUCTURE_CHAPTERS: PromptDefinition = {
  id: "restructure-chapters",
  name: "Restructure Chapters",
  source: "cli/lib/structure-detector.ts",
  command: "pnpm import-book",
  description:
    "Re-splits a text into logical divisions when the automated parser's chapter detection was wrong or found nothing.",
  hasTools: false,
  maxTurns: 3,
  template: `You are restructuring a philosophical text into logical divisions. The work has been classified as having a "{structureType}" structure.

Your task: read the full text below and identify every logical division point. Return the complete text split into ordered chapters/sections.

Rules:
- Preserve ALL of the original text — do not summarize or truncate.
- Each division should have a descriptive title.
- For "books" structure: look for "BOOK I", "BOOK II", etc.
- For "meditations": look for numbered meditations or reflections.
- For "letters": look for salutations, letter numbers, or addressees.
- For "dialogues": look for named dialogues or dramatic scene changes.
- For "aphorisms": group related aphorisms into thematic sections.
- For "propositions": group by proposition numbers or parts.
- For "chapters": look for chapter headings, numbers, or Roman numerals.
- For "continuous": split at major thematic transitions (aim for 3-10 divisions).

Return ONLY a JSON array of objects:
[
  {{ "title": "...", "content": "...", "order": 1 }},
  {{ "title": "...", "content": "...", "order": 2 }},
  ...
]

No other text.

FULL TEXT:
{fullText}`,
};

export const GENERATE_BOOK_METADATA: PromptDefinition = {
  id: "generate-book-metadata",
  name: "Generate Book Metadata",
  source: "cli/lib/structure-detector.ts",
  command: "pnpm import-book",
  description:
    "Generates rich catalog metadata for an imported book: description, era, region, school, and topics.",
  hasTools: false,
  maxTurns: 3,
  template: `You are a philosophy scholar generating catalog metadata for a reading platform.

Book: "{title}" by {author}

Sample text (first ~3000 characters):
{sample}

Generate rich metadata for this work. Return ONLY a JSON object:
{{
  "description": "<2-4 sentence description of the work suitable for a library catalog — what it's about, why it matters, its place in the philosophical tradition>",
  "era": "<exactly one of: Ancient, Medieval, Early Modern, Modern, Contemporary>",
  "region": "<geographic/cultural origin, exactly one of: Western, Indian, Chinese, Japanese, African, Latin American, Middle Eastern, Indigenous>",
  "school": "<primary philosophical school or tradition, e.g.: Analytic, Continental, Pragmatist, Existentialist, Scholastic, Stoic, Buddhist, Islamic, Christian, Jewish, Confucian, Daoist, Phenomenological, Rationalist, Empiricist>",
  "topics": ["<typically 2-5 topics, but use more for collections, anthologies, or encyclopedic works that genuinely span many subjects. Choose from this controlled list: Metaphysics, Ontology, Epistemology, Ethics, Logic, Aesthetics, Political Philosophy, Philosophy of Mind, Philosophy of Language, Philosophy of Science, Philosophy of Religion, Philosophy of History, Philosophy of Law, Philosophy of Education, Philosophy of Mathematics, Social Philosophy, Moral Psychology, Philosophical Anthropology, Philosophy of Action, Philosophy of Perception, Philosophy of Technology, Bioethics, Environmental Ethics, Feminist Philosophy, Critical Theory, Hermeneutics, Semiotics, Rhetoric, Cosmology, Theology, Mysticism, Soteriology, Eschatology, Consciousness Studies, Free Will, Personal Identity, Causation, Time, Space, Modality, Truth, Meaning, Reference, Intentionality, Rationality, Virtue Ethics, Deontology, Consequentialism, Natural Law, Rights Theory, Justice, Liberty, Equality, Power, Authority, Democracy, Alienation, Authenticity, Absurdism, Nihilism, Pessimism, Pluralism, Relativism, Skepticism, Naturalism, Idealism, Materialism, Dualism, Monism, Pantheism, Panentheism, Apophatic Theology, Process Philosophy, Pragmatics, Ordinary Language Philosophy, Philosophy of Literature, Philosophy of Music, Philosophy of Film, Game Theory, Decision Theory, Information Theory, Complexity Theory, Systems Theory, Phenomenology of Embodiment, Death and Dying, Love and Friendship, Happiness, Suffering, Beauty, Sublime>"]
}}

No other text.`,
};

// ---------------------------------------------------------------------------
// Book Review (pnpm review-book)
// ---------------------------------------------------------------------------

export const REVIEW_BOOK: PromptDefinition = {
  id: "review-book",
  name: "Review Book Definitions",
  source: "cli/review-book.ts",
  command: "pnpm review-book",
  description:
    "Reviews all definitions for a processed book, checking for accuracy, consistency, bias, missing book-level definitions, and accessibility.",
  hasTools: true,
  maxTurns: 20,
  template: `You are reviewing the definitions for the book "{title}" by {author} on a philosophy reading platform.

This platform has three layers of definitions:
1. GLOBAL: A neutral, modern, commonly-understood definition. Should be accessible to an 8th grader but respected by college students. Must NOT be biased toward any specific author.
2. BOOK-LEVEL: How this specific author uses the term in this specific book. Only needed when the author's usage differs from the modern standard.
3. IN-CONTEXT: What the author means in a specific passage (not shown here — we're reviewing the first two layers).

You can look up full definition details with:
  npx tsx cli/lib/lookup.ts definition <slug>

You can see all terms for this book with:
  npx tsx cli/lib/lookup.ts book-terms {bookId}

Review the following definitions for:
1. ACCURACY: Are the global definitions correct and neutral?
2. CONSISTENCY: Are they consistent across the book? Does the same concept get described the same way?
3. BIAS: Are any global definitions biased toward this specific author rather than being truly global?
4. MISSING BOOK-LEVEL: Should any terms have a book-level definition that currently don't?
5. UNNECESSARY BOOK-LEVEL: Do any terms have a book-level definition that isn't needed (author uses the standard meaning)?
6. ACCESSIBILITY: Would an 8th grader understand the global definitions?

TERMS TO REVIEW:

{termSummary}

Look up specific terms as needed for more detail. Then provide a structured report with:
- Issues found (with severity: high/medium/low)
- Specific suggestions for fixes
- Overall quality score (1-10)

Return your report as plain text, not JSON.`,
};

/**
 * Interpolate {variableName} placeholders in a template.
 * Double braces {{ and }} are treated as literal braces.
 */
export function interpolate(template: string, vars: Record<string, string>): string {
  return template
    .replace(/\{\{/g, '\x00')  // temporarily escape {{
    .replace(/\}\}/g, '\x01')  // temporarily escape }}
    .replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? `{${key}}`)
    .replace(/\x00/g, '{')     // restore {
    .replace(/\x01/g, '}');    // restore }
}

// ---------------------------------------------------------------------------
// All prompts — for the admin UI
// ---------------------------------------------------------------------------

export const ALL_PROMPTS: PromptDefinition[] = [
  DETECT_STRUCTURE,
  RESTRUCTURE_CHAPTERS,
  GENERATE_BOOK_METADATA,
  SPLIT_INTO_SECTIONS,
  IDENTIFY_TERMS,
  GENERATE_DEFINITIONS,
  SUGGEST_VIDEO_MATCHES,
  REVIEW_BOOK,
];
