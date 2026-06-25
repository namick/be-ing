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
    "Identifies section boundaries in a chapter's raw text. Returns lightweight boundary markers (titles, descriptions, start markers) — NOT the text itself.",
  hasTools: false,
  maxTurns: 3,
  template: `You are processing a philosophy text for a two-pane reading platform. The left pane shows the text; the right pane shows contextual definitions when the reader scrolls to a section.

Split this text into logical reading sections at natural thematic breaks. Each section should be a bite-sized reading unit of roughly 150-300 words (one screen of text).

BOOK CONTEXT:
- Title: "{bookTitle}"
- Author: {author}
- Structure type: {structureType}

SECTION SIZE GUIDELINES:
- Target ~150-300 words per section (one comfortable screen of reading)
- For aphoristic works (Nietzsche): group 2-5 related aphorisms thematically
- For dialogues (Plato): split at natural conversation breaks
- For continuous prose: split at argument transitions or paragraph breaks
- A chapter with 3,000 words should yield roughly 10-20 sections

For each section, provide:
- sectionKey: a URL-friendly identifier (lowercase, hyphens, e.g., "will-to-truth"). Use descriptive, stable IDs — not numbers.
- title: a short descriptive title for the section
- description: a 1-2 sentence summary of the section's theme. This is shown as ambient context in the right pane when the reader scrolls to this section, so it should orient the reader to what the passage is about.
- startMarker: the first 10-20 words of the section, copied EXACTLY from the text (enough to be a unique match). This is used by code to find where the section starts in the raw text.

IMPORTANT: Do NOT return the section text. Only return the boundary metadata above. The code will split the text at the startMarker positions.

IMPORTANT: The startMarker for the FIRST section must match the very beginning of the text. Copy the opening words exactly.

IMPORTANT: Each startMarker must be unique within the chapter. If the first 10 words aren't unique, include more words until the marker is unique.

Return ONLY a JSON array of sections in order. No other text.

\`\`\`json
[
  {{
    "sectionKey": "will-to-truth",
    "title": "The Will to Truth",
    "description": "Nietzsche questions why we value truth over untruth...",
    "startMarker": "1. The Will to Truth, which is to tempt us"
  }}
]
\`\`\`

TEXT:
{rawText}`,
};

// ---------------------------------------------------------------------------
// Annotation Pipeline — session-cached AI calls + code-side link insertion
//
// These prompts run within a single resumed session. The section text is
// sent only in step 1; step 2 references it from session cache. The final
// annotation step (inserting [term](#anchor) links) is done in code by
// src/lib/ai/annotate-links.ts — no AI call.
// ---------------------------------------------------------------------------

export const IDENTIFY_TERMS: PromptDefinition = {
  id: "identify-terms",
  name: "Identify Terms (Step 1/2)",
  source: "src/lib/ai/claude-provider.ts",
  command: "pnpm process-chapter",
  description:
    "Identifies philosophical terms and vocabulary in section text. First step of the annotation pipeline — establishes section text in session cache.",
  hasTools: false,
  maxTurns: 1,
  template: `Analyze these philosophical text sections. Sections marked TARGET should be analyzed; CONTEXT sections are for understanding only.

TARGET SECTIONS: {targetSectionKeys}

SECTIONS:
{sectionContent}

Find philosophical terms, proper nouns, and advanced vocabulary in the TARGET sections that need definitions for a general reader.

LINKING THRESHOLD: Would an 8th grader understand this word in its philosophical sense?

Include:
- Words with a specific philosophical meaning different from common usage (e.g., "gratuitous" means "without justification" in philosophy)
- Technical vocabulary from philosophy, theology, or metaphysics
- Foreign phrases (e.g., "ad infinitum")
- Names of philosophers or thinkers referenced in the text
- Advanced vocabulary even if not exclusively philosophical (e.g., "surfeit," "evanescent")
- Compound philosophical phrases as separate terms (e.g., "ontological poverty" separate from "ontological")

Do NOT include common words unless used in a clearly technical way.
Grammatical variants get distinct entries: "contingency" (noun) and "contingent" (adjective) are separate.
For archaic spellings (e.g., "Perswaded"), use the modern spelling for the slug but keep the original spelling as the term. Set nonStandardUsage: true.

Return JSON:
{{
  "terms": [
    {{
      "term": "contingency",
      "slug": "contingency",
      "occurrences": [{{ "sectionKey": "section-key", "surroundingContext": "the sentence containing it" }}],
      "nonStandardUsage": false
    }}
  ]
}}`,
};

export const GENERATE_IN_CONTEXT: PromptDefinition = {
  id: "generate-in-context",
  name: "Generate In-Context Definition (Step 2/N)",
  source: "src/lib/ai/claude-provider.ts",
  command: "pnpm process-chapter",
  description:
    "Generates a single in-context definition for one term occurrence. Runs in the same session — section text is cached. Called once per term occurrence.",
  hasTools: false,
  maxTurns: 1,
  template: `What does "{term}" mean in this specific passage: "{surroundingContext}"

Write a concise in-context explanation (25-60 words). Be as brief as possible while conveying the full meaning.
- Start with "{authorShortName} ..." (e.g., "{authorShortName} says...", "{authorShortName} means...", "Here, {authorShortName}...")
- Fragments and dashes are fine — complete sentences are NOT required
- Explain what the word means in THIS specific sentence
- No filler words, no over-explanation
- If the term is an archaic spelling (e.g., "Perswaded" for "persuaded"), define the modern word naturally — do NOT comment on the spelling

<good_examples>
<example term="wonder">
Here Hart means the profound amazement that anything exists at all — not curiosity about how things work, but shock that there is a world rather than nothing.
</example>
<example term="contingent">
Hart states the principle of causality: the contingent is always contingent on something else — whatever does not contain the reason for its own existence must depend on something outside itself.
</example>
<example term="givenness">
Hart says children are open to the givenness of the world — they experience reality as a pure gift, without demanding reasons for why anything is the way it is.
</example>
<example term="nothingness">
Hart says God is known as the reality beyond the 'awful shadow of potential nothingness' that falls across all finite things — everything in nature could cease to exist, and God is what stands beyond that abyss.
</example>
</good_examples>

<bad_examples reason="too long and wordy — avoid this style">
<example term="metaphysical">
Here, Descartes uses "Metaphysical" to describe a doubt that exists only at the most abstract, theoretical level — far removed from ordinary practical reasoning. In simpler terms, he is acknowledging that his worry about a deceiving God is not the kind of doubt that arises from everyday experience, but one that only surfaces when pushing philosophy to its most fundamental extremes. The word signals that he recognizes this doubt as unusual and technically constructed, yet still philosophically serious enough to demand a resolution.
</example>
<example term="omnipotency">
Here, Descartes uses "Omnipotency" to mean God's unlimited power to create anything and everything, a power so vast it cannot be constrained by what Descartes himself has managed to prove through doubt. In simpler terms: just because I haven't yet proven other things exist doesn't mean God couldn't have made them. The word does logical work here — God's infinite creative power becomes the bridge that carries Descartes from his narrow certainty of self and God toward the reasonable conclusion that a whole world of other beings likely exists.
</example>
</bad_examples>

Return ONLY the in-context text, no JSON, no quotes.`,
};

export const IDENTIFY_AND_DEFINE: PromptDefinition = {
  id: "identify-and-define",
  name: "Identify & Define (Batched)",
  source: "src/lib/ai/claude-provider.ts",
  command: "pnpm process-chapter",
  description:
    "Batched alternative to the two-step pipeline: identifies terms AND writes an in-context definition for every occurrence in a single call. One call per batch of sections — no session resume, no context-only sections.",
  hasTools: false,
  maxTurns: 1,
  template: `Analyze these philosophical text sections. Process ALL sections.

SECTIONS:
{sectionContent}

Find philosophical terms, proper nouns, and advanced vocabulary in the sections that need definitions for a general reader.

LINKING THRESHOLD: Would an 8th grader understand this word in its philosophical sense?

Include:
- Words with a specific philosophical meaning different from common usage (e.g., "gratuitous" means "without justification" in philosophy)
- Technical vocabulary from philosophy, theology, or metaphysics
- Foreign phrases (e.g., "ad infinitum")
- Names of philosophers or thinkers referenced in the text
- Advanced vocabulary even if not exclusively philosophical (e.g., "surfeit," "evanescent")
- Compound philosophical phrases as separate terms (e.g., "ontological poverty" separate from "ontological")

Do NOT include common words unless used in a clearly technical way.
Grammatical variants get distinct entries: "contingency" (noun) and "contingent" (adjective) are separate.
For archaic spellings (e.g., "Perswaded"), use the modern spelling for the slug but keep the original spelling as the term. Set nonStandardUsage: true.

For EVERY occurrence of each term, write a concise in-context explanation (25-60 words) of what the term means in that specific passage. Be as brief as possible while conveying the full meaning.
- Start with "{authorShortName} ..." (e.g., "{authorShortName} says...", "{authorShortName} means...", "Here, {authorShortName}...")
- Fragments and dashes are fine — complete sentences are NOT required
- Explain what the word means in THIS specific sentence
- No filler words, no over-explanation
- If the term is an archaic spelling (e.g., "Perswaded" for "persuaded"), define the modern word naturally — do NOT comment on the spelling

<good_examples>
<example term="wonder">
Here Hart means the profound amazement that anything exists at all — not curiosity about how things work, but shock that there is a world rather than nothing.
</example>
<example term="contingent">
Hart states the principle of causality: the contingent is always contingent on something else — whatever does not contain the reason for its own existence must depend on something outside itself.
</example>
<example term="givenness">
Hart says children are open to the givenness of the world — they experience reality as a pure gift, without demanding reasons for why anything is the way it is.
</example>
<example term="nothingness">
Hart says God is known as the reality beyond the 'awful shadow of potential nothingness' that falls across all finite things — everything in nature could cease to exist, and God is what stands beyond that abyss.
</example>
</good_examples>

<bad_examples reason="too long and wordy — avoid this style">
<example term="metaphysical">
Here, Descartes uses "Metaphysical" to describe a doubt that exists only at the most abstract, theoretical level — far removed from ordinary practical reasoning. In simpler terms, he is acknowledging that his worry about a deceiving God is not the kind of doubt that arises from everyday experience, but one that only surfaces when pushing philosophy to its most fundamental extremes. The word signals that he recognizes this doubt as unusual and technically constructed, yet still philosophically serious enough to demand a resolution.
</example>
<example term="omnipotency">
Here, Descartes uses "Omnipotency" to mean God's unlimited power to create anything and everything, a power so vast it cannot be constrained by what Descartes himself has managed to prove through doubt. In simpler terms: just because I haven't yet proven other things exist doesn't mean God couldn't have made them. The word does logical work here — God's infinite creative power becomes the bridge that carries Descartes from his narrow certainty of self and God toward the reasonable conclusion that a whole world of other beings likely exists.
</example>
</bad_examples>

One occurrences entry per distinct appearance of the term, each with its own inContext.

Return ONLY this JSON:
{{
  "terms": [
    {{
      "term": "contingency",
      "slug": "contingency",
      "nonStandardUsage": false,
      "occurrences": [
        {{
          "sectionKey": "section-key",
          "surroundingContext": "the sentence containing this occurrence",
          "inContext": "{authorShortName} means ... (25-60 words)"
        }}
      ]
    }}
  ]
}}`,
};

// Legacy annotate prompt — kept for reference and admin UI display.
// Link insertion is now done deterministically in code, which is faster,
// free, and never fails to parse.
export const ANNOTATE_SECTIONS: PromptDefinition = {
  id: "annotate-sections",
  name: "Annotate Section Text (Legacy)",
  source: "src/lib/ai/claude-provider.ts",
  command: "pnpm process-chapter",
  description:
    "Legacy AI annotation step. Replaced by code-side link insertion (src/lib/ai/annotate-links.ts), which builds [term](#anchor-id) links from the definitions data deterministically.",
  hasTools: false,
  maxTurns: 1,
  template: `Now annotate the TARGET section text by adding [term](#anchor-id) markdown links at every occurrence of the terms you identified and defined.

TARGET SECTIONS TO ANNOTATE: {targetSectionKeys}

CRITICAL RULES:
- Link terms EVERY TIME they appear, not just the first occurrence
- Use the exact anchorId from the definitions you generated (def-slug, def-slug-2, etc.)
- Preserve all original text exactly — only add the markdown link syntax around terms
- A reader should never have to scroll back to remember a definition

Return JSON:
{{
  "annotatedSections": [
    {{
      "sectionKey": "section-key",
      "markdownContent": "The full section text with [term](#def-slug) links added..."
    }}
  ]
}}`,
};

// ---------------------------------------------------------------------------
// Definition Generation (pnpm generate-definitions)
// ---------------------------------------------------------------------------

export const GENERATE_GLOBAL_DEFINITION: PromptDefinition = {
  id: "generate-global-definition",
  name: "Generate Global Definition",
  source: "cli/generate-definitions.ts",
  command: "pnpm generate-definitions",
  description:
    "Generates a neutral, accessible global definition for a philosophical term. Should be understood by an 8th grader but respected by college students.",
  hasTools: false,
  maxTurns: 1,
  template: `Define the philosophical term "{term}" for a reading platform.

REQUIREMENTS:
- 1-3 sentences (30-80 words). Be as brief as possible while conveying the full meaning.
- Fragments and dashes are fine — complete sentences are NOT required
- Accessible to an 8th grader but accurate enough for college students
- Neutral — do NOT bias toward any specific philosopher or tradition
- Start with what the term means in its most common philosophical usage
- For proper nouns, give identity + significance
- For foreign phrases, include the literal translation
- For archaic spellings (e.g., "Perswaded" for "persuaded"), define the modern word naturally — do NOT flag the spelling as unusual or suggest checking it

<good_examples>
<example term="Metaphysical">
Relating to metaphysics — the branch of philosophy that investigates the fundamental nature of reality beyond what is physical. Metaphysical questions concern being, existence, causation, possibility, and necessity.
</example>
<example term="Contingent">
Not necessary; could have been otherwise or might not have been at all. In metaphysics, a contingent thing depends on something else for its existence.
</example>
<example term="Wonder">
In philosophy, wonder (Greek: thaumazein) is not mere curiosity about facts but a deep astonishment at the very existence of things. Both Plato and Aristotle identified it as the origin of all philosophical thinking.
</example>
<example term="Being">
In philosophy, 'being' refers not to any particular thing that exists but to the sheer fact or mystery of existence itself — the underlying reality that makes it possible for anything to be real at all.
</example>
<example term="Cosmology">
The study of the origin, structure, and evolution of the universe as a whole. Physical cosmology uses physics and astronomy; philosophical cosmology asks deeper questions about why there is a universe at all.
</example>
<example term="Intrinsic">
Belonging to the essential nature of something; inherent rather than coming from outside. A thing's intrinsic properties are those it has in and of itself, independent of its relations to other things.
</example>
</good_examples>

<bad_examples reason="too long and wordy — avoid this style">
<example term="metaphysical">
The adjective 'metaphysical' describes anything relating to metaphysics — the philosophical study of the most basic features of reality, existence, and being. Something is metaphysical when it concerns questions or entities that go beyond what can be directly observed or measured: things like the soul, God, ultimate causes, or the nature of being itself. Metaphysical claims are often contrasted with empirical claims, which can be tested through experience.
</example>
<example term="Perswaded">
"Perswaded" does not appear to be a standard philosophical term. It may be an archaic or variant spelling of persuaded, which in philosophy relates to the study of rhetoric, argumentation, and belief formation — examining what legitimately changes a person's mind versus what merely manipulates them. If you meant a different term, please check the spelling and try again.
</example>
<example term="omnipotency">
Omnipotency (also called omnipotence) refers to the philosophical concept of having unlimited or infinite power — the ability to do anything that is possible to do. Most commonly discussed in philosophy of religion, it is traditionally attributed to God or a supreme being as one of the divine attributes. Philosophers debate its exact limits: for example, can an omnipotent being create a stone so heavy it cannot lift it?
</example>
<example term="Independent perfect Being">
An "Independent perfect Being" refers to a concept in philosophy of religion and metaphysics describing an entity that exists entirely on its own — needing nothing outside itself to exist — and possesses all possible positive qualities to their highest degree, such as unlimited knowledge, power, and goodness. This idea appears across many traditions as a way of describing what a divine or ultimate being would have to be like if such a being exists.
</example>
</bad_examples>

Return ONLY the definition text. No JSON, no quotes, no labels.`,
};

export const GENERATE_GLOBAL_DEFINITIONS_BATCH: PromptDefinition = {
  id: "generate-global-definitions-batch",
  name: "Generate Global Definitions (Batched)",
  source: "cli/generate-definitions.ts",
  command: "pnpm generate-definitions",
  description:
    "Batched version of Generate Global Definition: defines many terms in one call so the static criteria + examples are sent once per batch instead of once per term. Returns a JSON array of { term, slug, description }. Single-term generation (GENERATE_GLOBAL_DEFINITION) is the per-term retry fallback.",
  hasTools: false,
  maxTurns: 1,
  template: `Define each philosophical term below for a reading platform. Write one definition per term.

TERMS TO DEFINE:
{termList}

REQUIREMENTS (apply to EVERY definition):
- 1-3 sentences (30-80 words). Be as brief as possible while conveying the full meaning.
- Fragments and dashes are fine — complete sentences are NOT required
- Accessible to an 8th grader but accurate enough for college students
- Neutral — do NOT bias toward any specific philosopher or tradition
- Start with what the term means in its most common philosophical usage
- For proper nouns, give identity + significance
- For foreign phrases, include the literal translation
- For archaic spellings (e.g., "Perswaded" for "persuaded"), define the modern word naturally — do NOT flag the spelling as unusual or suggest checking it
- Define each term on its own merits — do NOT reference the other terms in the list

<good_examples>
<example term="Metaphysical">
Relating to metaphysics — the branch of philosophy that investigates the fundamental nature of reality beyond what is physical. Metaphysical questions concern being, existence, causation, possibility, and necessity.
</example>
<example term="Contingent">
Not necessary; could have been otherwise or might not have been at all. In metaphysics, a contingent thing depends on something else for its existence.
</example>
<example term="Wonder">
In philosophy, wonder (Greek: thaumazein) is not mere curiosity about facts but a deep astonishment at the very existence of things. Both Plato and Aristotle identified it as the origin of all philosophical thinking.
</example>
<example term="Being">
In philosophy, 'being' refers not to any particular thing that exists but to the sheer fact or mystery of existence itself — the underlying reality that makes it possible for anything to be real at all.
</example>
<example term="Cosmology">
The study of the origin, structure, and evolution of the universe as a whole. Physical cosmology uses physics and astronomy; philosophical cosmology asks deeper questions about why there is a universe at all.
</example>
<example term="Intrinsic">
Belonging to the essential nature of something; inherent rather than coming from outside. A thing's intrinsic properties are those it has in and of itself, independent of its relations to other things.
</example>
</good_examples>

<bad_examples reason="too long and wordy — avoid this style">
<example term="metaphysical">
The adjective 'metaphysical' describes anything relating to metaphysics — the philosophical study of the most basic features of reality, existence, and being. Something is metaphysical when it concerns questions or entities that go beyond what can be directly observed or measured: things like the soul, God, ultimate causes, or the nature of being itself. Metaphysical claims are often contrasted with empirical claims, which can be tested through experience.
</example>
<example term="Perswaded">
"Perswaded" does not appear to be a standard philosophical term. It may be an archaic or variant spelling of persuaded, which in philosophy relates to the study of rhetoric, argumentation, and belief formation — examining what legitimately changes a person's mind versus what merely manipulates them. If you meant a different term, please check the spelling and try again.
</example>
<example term="omnipotency">
Omnipotency (also called omnipotence) refers to the philosophical concept of having unlimited or infinite power — the ability to do anything that is possible to do. Most commonly discussed in philosophy of religion, it is traditionally attributed to God or a supreme being as one of the divine attributes. Philosophers debate its exact limits: for example, can an omnipotent being create a stone so heavy it cannot lift it?
</example>
<example term="Independent perfect Being">
An "Independent perfect Being" refers to a concept in philosophy of religion and metaphysics describing an entity that exists entirely on its own — needing nothing outside itself to exist — and possesses all possible positive qualities to their highest degree, such as unlimited knowledge, power, and goodness. This idea appears across many traditions as a way of describing what a divine or ultimate being would have to be like if such a being exists.
</example>
</bad_examples>

Return ONLY a JSON array — one object per term, in the same order, echoing back the term and slug EXACTLY as given so each definition can be matched to its term:

\`\`\`json
[
  {{ "term": "Metaphysical", "slug": "metaphysical", "description": "Relating to metaphysics — the branch of philosophy that investigates the fundamental nature of reality beyond what is physical. Metaphysical questions concern being, existence, causation, possibility, and necessity." }}
]
\`\`\``,
};

// Legacy combined prompt — kept for reference and admin UI display
export const ANNOTATE_AND_DEFINE: PromptDefinition = {
  id: "annotate-and-define",
  name: "Annotate & Define (Legacy Combined)",
  source: "src/lib/ai/claude-provider.ts",
  command: "pnpm process-chapter",
  description:
    "Legacy single-call version. Now replaced by the session-cached pipeline (IDENTIFY_TERMS → GENERATE_IN_CONTEXT) plus code-side link insertion (src/lib/ai/annotate-links.ts).",
  hasTools: false,
  maxTurns: 3,
  template: "(see IDENTIFY_TERMS and GENERATE_IN_CONTEXT)",
};

export const SUGGEST_VIDEO_MATCHES: PromptDefinition = {
  id: "suggest-video-matches",
  name: "Suggest Video Matches",
  source: "src/lib/ai/claude-provider.ts",
  command: "pnpm process-chapter",
  description:
    "Matches ambient background video styles to text sections based on thematic relevance and mood.",
  hasTools: false,
  maxTurns: 3,
  template: `Match ambient background video styles to philosophical text sections. Each style represents a visual mood for the reading background.

SECTIONS:
{sectionList}

AVAILABLE VIDEO STYLES (grouped by category):
{videoStyleList}

For each section, suggest the best matching video style. Consider the philosophical theme, mood, and imagery that would complement the text.

Return ONLY a JSON array:
[{{ "sectionKey": "section-key", "videoStyle": "category/style", "confidence": 0.85, "reasoning": "brief explanation" }}]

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
    "Identifies chapter/division boundaries in a text when the parser's splits are wrong. Returns boundary markers — NOT the text itself.",
  hasTools: false,
  maxTurns: 3,
  template: `You are restructuring a philosophical text into logical divisions. The work has been classified as having a "{structureType}" structure.

Your task: read the full text below and identify every logical division point. Return ONLY the boundary markers — do NOT return the text itself. The code will split the text at the boundaries you identify.

Rules:
- For "books" structure: look for "BOOK I", "BOOK II", etc.
- For "meditations": look for numbered meditations or reflections.
- For "letters": look for salutations, letter numbers, or addressees.
- For "dialogues": look for named dialogues or dramatic scene changes.
- For "aphorisms": group related aphorisms into thematic chapters/parts.
- For "propositions": group by proposition numbers or parts.
- For "chapters": look for chapter headings, numbers, or Roman numerals.
- For "continuous": split at major thematic transitions (aim for 3-10 divisions).

For each division, provide:
- title: a descriptive title for the division
- startMarker: the first 10-20 words of the division, copied EXACTLY from the text (enough to uniquely identify where it starts)

IMPORTANT: The startMarker for the FIRST division must match the very beginning of the text.
IMPORTANT: Each startMarker must be unique. Include enough words to be unambiguous.
IMPORTANT: Do NOT return the division text. Only return the boundary metadata.

Return ONLY a JSON array of objects in order:

\`\`\`json
[
  {{ "title": "Preface", "startMarker": "SUPPOSING that Truth is a woman" }},
  {{ "title": "Chapter I: Prejudices of Philosophers", "startMarker": "CHAPTER I. PREJUDICES OF PHILOSOPHERS" }}
]
\`\`\`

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
    "Reviews all definitions for a processed book, checking global definition accuracy, consistency, bias, in-context usage coverage, and accessibility.",
  hasTools: true,
  maxTurns: 20,
  template: `You are reviewing the definitions for the book "{title}" by {author} on a philosophy reading platform.

This platform has two layers of definitions:
1. GLOBAL: A neutral, modern, commonly-understood definition. Should be accessible to an 8th grader but respected by college students. Must NOT be biased toward any specific author.
2. IN-CONTEXT: What the author means in a specific passage. These live on definition occurrences and should capture author-specific or passage-specific usage without polluting the global definition.

You can look up full definition details with:
  npx tsx cli/lib/lookup.ts definition <slug>

You can see all terms for this book with:
  npx tsx cli/lib/lookup.ts book-terms {bookId}

Review the following definitions for:
1. ACCURACY: Are the global definitions correct and neutral?
2. CONSISTENCY: Are they consistent across the book? Does the same concept get described the same way?
3. BIAS: Are any global definitions biased toward this specific author rather than being truly global?
4. USAGE COVERAGE: Do any terms need closer inspection because the author's usage may require stronger in-context explanations?
5. TERM SELECTION: Are any important philosophical terms missing, or are any selected terms too ordinary to define?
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

/**
 * Extract the {placeholder} variable names a template requires, in first-seen
 * order, deduped. Mirrors interpolate()'s brace handling: literal {{ }} (used
 * for JSON examples inside templates) are ignored, so only real template
 * variables are returned. Used to render task-aware benchmark-fixture forms and
 * to validate that a fixture supplies every variable its prompt needs.
 */
export function extractPlaceholders(template: string): string[] {
  const scrubbed = template
    .replace(/\{\{/g, '\x00')  // hide literal {{
    .replace(/\}\}/g, '\x01'); // hide literal }}
  const seen = new Set<string>();
  const names: string[] = [];
  for (const match of scrubbed.matchAll(/\{(\w+)\}/g)) {
    const name = match[1];
    if (!seen.has(name)) {
      seen.add(name);
      names.push(name);
    }
  }
  return names;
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
  GENERATE_IN_CONTEXT,
  IDENTIFY_AND_DEFINE,
  GENERATE_GLOBAL_DEFINITION,
  GENERATE_GLOBAL_DEFINITIONS_BATCH,
  SUGGEST_VIDEO_MATCHES,
  REVIEW_BOOK,
];
