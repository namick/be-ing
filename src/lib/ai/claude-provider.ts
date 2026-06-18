import { query } from "@anthropic-ai/claude-agent-sdk";
import type {
  AIProvider,
  SectionBoundary,
  SectionContent,
  AnnotationResult,
  TermIdentification,
  DefinitionDraft,
  VideoMatch,
} from "./types";
import { extractJsonArray, extractJsonObject } from "./parse-json-response";
import { annotateLinks, dropUnlinkedOccurrences } from "./annotate-links";
import {
  SPLIT_INTO_SECTIONS,
  IDENTIFY_TERMS,
  GENERATE_IN_CONTEXT,
  IDENTIFY_AND_DEFINE,
  SUGGEST_VIDEO_MATCHES,
  interpolate,
} from "./prompts";

const CLAUDE_CODE_PATH = process.env.CLAUDE_CODE_PATH || "claude";
const MODEL = process.env.CLAUDE_MODEL || "opus";
const QUERY_TIMEOUT_MS = 10 * 60 * 1000;
const MAX_QUERY_RETRIES = 2;
const RETRY_BASE_DELAY_MS = 2000;

// error_max_turns fires when the model returns an empty turn (e.g. after a
// rate-limit event) that exhausts maxTurns:1 — a clean retry resolves it.
function isTransientQueryError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.message.includes(": error_max_turns");
}

const ANNOTATION_SYSTEM_PROMPT =
  "You are a philosophy text annotator for a reading platform. " +
  "Respond with ONLY the requested format — no extra prose.";

/**
 * Extract a short surname from a full author name.
 * "Nietzsche, Friedrich Wilhelm" → "Nietzsche"
 * "David Bentley Hart" → "Hart"
 */
export function shortAuthorName(fullName: string): string {
  if (fullName.includes(",")) {
    return fullName.split(",")[0].trim();
  }
  const parts = fullName.trim().split(/\s+/);
  return parts[parts.length - 1];
}

/**
 * Run a query through the Claude Agent SDK with performance-optimized options.
 * Retries up to MAX_QUERY_RETRIES times on transient SDK errors (e.g. error_max_turns
 * caused by rate-limit-induced empty assistant turns) with exponential backoff.
 */
async function runQuery(prompt: string, options?: {
  label?: string;
  resume?: string;
  effort?: "low" | "medium" | "high";
  systemPrompt?: string;
  persistSession?: boolean;
}): Promise<{ result: string; sessionId: string }> {
  const tag = options?.label ? `[${options.label}]` : "";

  for (let attempt = 0; attempt <= MAX_QUERY_RETRIES; attempt++) {
    if (attempt > 0) {
      const delayMs = RETRY_BASE_DELAY_MS * Math.pow(2, attempt - 1);
      console.log(`  ${tag} Transient error — retrying in ${delayMs / 1000}s (attempt ${attempt + 1}/${MAX_QUERY_RETRIES + 1})...`);
      await new Promise((r) => setTimeout(r, delayMs));
    }

    const start = Date.now();
    const elapsed = () => ((Date.now() - start) / 1000).toFixed(1);

    console.log(`  ${tag} Starting query (prompt: ${prompt.length} chars)...`);

    let sessionId = "";

    const queryOptions: Record<string, unknown> = {
      model: MODEL,
      maxTurns: 1,
      tools: [],
      thinking: { type: "disabled" },
      effort: options?.effort || "low",
      settingSources: [],
      systemPrompt: options?.systemPrompt ?? ANNOTATION_SYSTEM_PROMPT,
      pathToClaudeCodeExecutable: CLAUDE_CODE_PATH,
    };

    if (options?.resume) {
      queryOptions.resume = options.resume;
    }

    if (options?.persistSession === false) {
      queryOptions.persistSession = false;
    }

    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => {
        reject(new Error(`${tag} Query timed out after ${QUERY_TIMEOUT_MS / 1000}s`));
      }, QUERY_TIMEOUT_MS);
    });

    const queryPromise = (async () => {
      for await (const msg of query({
        prompt,
        options: queryOptions,
      })) {
        if ("session_id" in msg && msg.session_id) {
          sessionId = msg.session_id as string;
        }

        if (msg.type === "result") {
          if (msg.subtype === "success" && msg.result) {
            console.log(`  ${tag} Completed in ${elapsed()}s (result: ${msg.result.length} chars)`);
            return { result: msg.result.trim(), sessionId };
          }
          throw new Error(`${tag} Query failed after ${elapsed()}s: ${msg.subtype}`);
        } else if (msg.type === "assistant") {
          const contentLen = typeof msg.message?.content === "string"
            ? msg.message.content.length
            : Array.isArray(msg.message?.content)
              ? msg.message.content.reduce((n: number, b: unknown) => n + ((b as { text?: string }).text?.length || 0), 0)
              : 0;
          console.log(`  ${tag} [${elapsed()}s] assistant (${contentLen} chars)`);
        } else if (msg.type === "system") {
          console.log(`  ${tag} [${elapsed()}s] system: ${(msg as { type: string; subtype?: string }).subtype || ""}`);
        } else {
          console.log(`  ${tag} [${elapsed()}s] ${msg.type}`);
        }
      }
      throw new Error(`${tag} No result from Claude query after ${elapsed()}s`);
    })();

    try {
      return await Promise.race([queryPromise, timeoutPromise]);
    } catch (error) {
      if (attempt < MAX_QUERY_RETRIES && isTransientQueryError(error)) {
        console.log(`  ${tag} Transient error detected: ${error instanceof Error ? error.message : String(error)}`);
        continue;
      }
      throw error;
    }
  }

  // Unreachable — loop always returns or throws
  throw new Error(`${tag} Exhausted retries`);
}

export class ClaudeAIProvider implements AIProvider {
  /**
   * Maximum chapter text size (in characters) that can be sent to the AI
   * in a single split call. Chapters larger than this are pre-split into
   * batches at natural boundaries before being sent to the AI.
   */
  private static readonly SPLIT_MAX_CHARS = 200_000;

  async splitIntoSections(rawText: string, bookContext: {
    title: string;
    author: string;
    structureType?: string;
  }): Promise<SectionBoundary[]> {
    // For texts under the limit, send the entire chapter in one call
    if (rawText.length <= ClaudeAIProvider.SPLIT_MAX_CHARS) {
      return this.splitSingleBatch(rawText, bookContext);
    }

    // Large text — pre-split into chunks and process in batches
    console.log(
      `  [split] Chapter is ${(rawText.length / 1024).toFixed(0)}KB — ` +
      `pre-splitting into batches (limit: ${(ClaudeAIProvider.SPLIT_MAX_CHARS / 1024).toFixed(0)}KB)`
    );

    const chunks = this.preSplitAtNaturalBoundaries(rawText);
    console.log(`  [split] Found ${chunks.length} natural chunks`);

    const batches = this.groupChunksIntoBatches(chunks);
    console.log(`  [split] Grouped into ${batches.length} batches`);

    // Process each batch and merge results
    const allBoundaries: SectionBoundary[] = [];
    const usedKeys = new Set<string>();

    for (let i = 0; i < batches.length; i++) {
      const batchText = batches[i];
      console.log(
        `  [split] Processing batch ${i + 1}/${batches.length} ` +
        `(${(batchText.length / 1024).toFixed(0)}KB)`
      );

      const batchBoundaries = await this.splitSingleBatch(batchText, bookContext);

      // Deduplicate section keys across batches
      for (const boundary of batchBoundaries) {
        if (usedKeys.has(boundary.sectionKey)) {
          let suffix = 2;
          while (usedKeys.has(`${boundary.sectionKey}-${suffix}`)) suffix++;
          boundary.sectionKey = `${boundary.sectionKey}-${suffix}`;
        }
        usedKeys.add(boundary.sectionKey);
        allBoundaries.push(boundary);
      }
    }

    console.log(`  [split] Merged result: ${allBoundaries.length} total sections from ${batches.length} batches`);
    return allBoundaries;
  }

  /**
   * Send a single text chunk to the AI for section splitting.
   */
  private async splitSingleBatch(rawText: string, bookContext: {
    title: string;
    author: string;
    structureType?: string;
  }): Promise<SectionBoundary[]> {
    const prompt = interpolate(SPLIT_INTO_SECTIONS.template, {
      rawText,
      bookTitle: bookContext.title,
      author: bookContext.author,
      structureType: bookContext.structureType || "chapters",
    });
    const { result } = await runQuery(prompt, {
      label: "split",
      effort: "low",
      persistSession: false,
    });

    return extractJsonArray(result) as SectionBoundary[];
  }

  /**
   * Pre-split large text at natural boundaries for batched processing.
   *
   * Tries structural markers first (§, numbered sections, CHAPTER, BOOK, etc.),
   * then falls back to paragraph boundaries (double newlines).
   */
  private preSplitAtNaturalBoundaries(text: string): string[] {
    // Normalize \r\n to \n so paragraph-boundary splitting works on all platforms
    const normalized = text.replace(/\r\n/g, "\n");

    // Try structural markers: §, numbered sections, Roman numeral headings, etc.
    const structuralPattern = /(?=(?:^|\n)(?:§\s*\d+|CHAPTER\s|BOOK\s|PART\s|SECTION\s|(?:^|\n)[IVXLCDM]+\.\s))/i;
    let parts = normalized.split(structuralPattern).filter((p) => p.length > 0);

    if (parts.length > 1) {
      console.log(`  [split] Pre-split using structural markers (${parts.length} chunks)`);
      return parts;
    }

    // Fallback: split at paragraph boundaries (double newlines)
    parts = normalized.split(/\n\n+/).filter((p) => p.length > 0);

    if (parts.length > 1) {
      console.log(`  [split] Pre-split using paragraph boundaries (${parts.length} chunks)`);
      return parts;
    }

    // Last resort: return the whole text as a single chunk
    console.warn(`  [split] WARNING: No natural boundaries found — sending full text as one chunk`);
    return [text];
  }

  /**
   * Group pre-split chunks into batches that each fit under the size limit.
   * Preserves chunk ordering and joins chunks with double newlines.
   */
  private groupChunksIntoBatches(chunks: string[]): string[] {
    const batches: string[] = [];
    let currentBatch = "";

    for (const chunk of chunks) {
      const separator = currentBatch.length > 0 ? "\n\n" : "";
      const combined = currentBatch + separator + chunk;

      if (combined.length > ClaudeAIProvider.SPLIT_MAX_CHARS && currentBatch.length > 0) {
        // Current batch is full — push it and start a new one
        batches.push(currentBatch);
        currentBatch = chunk;
      } else {
        currentBatch = combined;
      }
    }

    // Push the last batch
    if (currentBatch.length > 0) {
      batches.push(currentBatch);
    }

    return batches;
  }

  /**
   * Legacy per-occurrence annotation pipeline. Production `process-chapter`
   * now uses {@link annotateAndDefineBatched}; this is retained only for the
   * `pnpm test-definitions --pipeline legacy` A/B regression harness.
   *
   * Call 1 (identify): Sends section text, identifies terms. ~20-40s.
   * Calls 2..N (in-context): One per term occurrence — generates ONLY the
   *   in-context definition (2-3 sentences). ~5-10s each. Session-cached.
   * Final step (annotate): Code inserts [term](#def-slug) links
   *   deterministically via annotateLinks() — no AI call.
   *
   * Global definition descriptions are NOT generated here — they're a separate
   * batch job. This pipeline only creates stub definition records and fills in
   * the in-context text per occurrence.
   */
  async annotateAndDefine(
    sections: SectionContent[],
    targetSectionKeys: string[],
    authorName: string,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _bookId?: string,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _existingDefinitions?: Array<{
      slug: string;
      term: string;
      description: string;
    }>,
  ): Promise<AnnotationResult> {
    const authorShort = shortAuthorName(authorName);
    const targetSet = new Set(targetSectionKeys);
    const sectionContent = sections
      .map((s) => {
        const label = targetSet.has(s.sectionKey) ? "TARGET" : "CONTEXT";
        return `[${s.sectionKey}] (${label}):\n${s.content}`;
      })
      .join("\n\n");

    // ---------------------------------------------------------------
    // Call 1: Identify terms (sends section text → establishes cache)
    // ---------------------------------------------------------------
    const identifyPrompt = interpolate(IDENTIFY_TERMS.template, {
      targetSectionKeys: targetSectionKeys.join(", "),
      sectionContent,
    });

    const { result: termsText, sessionId } = await runQuery(identifyPrompt, {
      label: `identify:${targetSectionKeys[0]}`,
      effort: "low",
    });

    const termsResult = extractJsonObject(termsText);
    const terms = (termsResult.terms || []) as TermIdentification[];
    console.log(`    Step 1: Found ${terms.length} terms`);

    if (terms.length === 0) {
      return {
        terms: [],
        definitions: [],
        annotatedSections: targetSectionKeys.map((key) => ({
          sectionKey: key,
          markdownContent: sections.find((s) => s.sectionKey === key)?.content || "",
        })),
      };
    }

    // ---------------------------------------------------------------
    // Calls 2..N: Generate in-context for each occurrence (one at a time)
    // ---------------------------------------------------------------
    // Build anchor IDs: first occurrence = def-slug, subsequent = def-slug-2, etc.
    const slugCounts = new Map<string, number>();
    const definitions: DefinitionDraft[] = [];

    for (const term of terms) {
      const occurrences: Array<{ sectionKey: string; inContext: string; anchorId: string }> = [];

      for (const occ of term.occurrences) {
        // Compute anchor ID
        const count = (slugCounts.get(term.slug) || 0) + 1;
        slugCounts.set(term.slug, count);
        const anchorId = count === 1 ? `def-${term.slug}` : `def-${term.slug}-${count}`;

        // Generate in-context (tiny call, session-cached)
        const inContextPrompt = interpolate(GENERATE_IN_CONTEXT.template, {
          term: term.term,
          surroundingContext: occ.surroundingContext.slice(0, 300),
          authorShortName: authorShort,
        });

        const { result: inContext } = await runQuery(inContextPrompt, {
          label: `ctx:${term.slug}`,
          resume: sessionId,
          effort: "low",
        });

        occurrences.push({
          sectionKey: occ.sectionKey,
          inContext: inContext.replace(/^["']|["']$/g, ""), // strip quotes if model wraps them
          anchorId,
        });

        console.log(`    in-context: ${term.term} → ${anchorId} (${inContext.length} chars)`);
      }

      definitions.push({
        term: term.term,
        slug: term.slug,
        description: term.term, // Placeholder — global definitions generated separately
        type: "text",
        occurrences,
      });
    }

    console.log(`    Step 2: Generated ${definitions.reduce((n, d) => n + d.occurrences.length, 0)} in-context definitions`);

    // ---------------------------------------------------------------
    // Final step: Insert [term](#anchor) links in code (no AI call)
    // ---------------------------------------------------------------
    const targetSections = sections.filter((s) => targetSet.has(s.sectionKey));
    const annotatedSections = annotateLinks(targetSections, definitions);
    console.log(`    Step 3: Annotated ${annotatedSections.length} sections (code-side link insertion)`);

    return { terms, definitions, annotatedSections };
  }

  /**
   * Batched annotation pipeline — the production path used by process-chapter.
   *
   * ONE call per batch of sections does term identification AND in-context
   * definition writing together, returning a single JSON payload. No session
   * resume, no context-only sections — each section is sent exactly once.
   * Link insertion stays code-side via annotateLinks() — no AI call.
   *
   * Global definition descriptions are NOT generated here — they're a separate
   * batch job. This pipeline only creates stub definition records and fills in
   * the in-context text per occurrence.
   *
   * @param slugCounts Optional anchor counter shared across batches. Pass one
   *   map per chapter so anchor IDs (def-slug, def-slug-2, ...) stay unique for
   *   a repeated term even when it spans batches — the reader keys in-context
   *   definitions by anchor ID across the whole chapter, so a collision would
   *   make one occurrence shadow another. Omit it to number within this call.
   */
  async annotateAndDefineBatched(
    sections: SectionContent[],
    authorName: string,
    slugCounts: Map<string, number> = new Map(),
  ): Promise<AnnotationResult> {
    const authorShort = shortAuthorName(authorName);
    const label = `batch:${sections[0].sectionKey}`;
    const sectionContent = sections
      .map((s) => `[${s.sectionKey}]:\n${s.content}`)
      .join("\n\n");

    const prompt = interpolate(IDENTIFY_AND_DEFINE.template, {
      authorShortName: authorShort,
      sectionContent,
    });

    const { result } = await runQuery(prompt, {
      label,
      effort: "low",
      persistSession: false,
    });

    type RawTerm = {
      term: string;
      slug: string;
      nonStandardUsage?: boolean;
      occurrences: Array<{
        sectionKey: string;
        surroundingContext: string;
        inContext: string;
      }>;
    };

    const parsed = extractJsonObject(result);
    let rawTerms = parsed.terms as RawTerm[] | undefined;
    if (!Array.isArray(rawTerms)) {
      // Tolerate a bare array response (missing { "terms": ... } wrapper)
      const bareArray = extractJsonArray(result);
      if (bareArray.length > 0) rawTerms = bareArray as RawTerm[];
    }
    if (!Array.isArray(rawTerms)) {
      throw new Error(
        `[${label}] Could not parse terms from batched annotation response (${result.length} chars)`,
      );
    }
    console.log(`    Batch: Found ${rawTerms.length} terms`);

    if (rawTerms.length === 0) {
      return {
        terms: [],
        definitions: [],
        annotatedSections: sections.map((s) => ({
          sectionKey: s.sectionKey,
          markdownContent: s.content,
        })),
      };
    }

    // Build anchor IDs in code, exactly like the legacy path:
    // first occurrence of a slug = def-slug, subsequent = def-slug-2, etc.
    // slugCounts is shared across batches by the caller so the count keeps
    // climbing for a term that recurs in a later batch.
    const terms: TermIdentification[] = [];
    const definitions: DefinitionDraft[] = [];

    for (const raw of rawTerms) {
      const rawOccurrences = raw.occurrences || [];

      terms.push({
        term: raw.term,
        slug: raw.slug,
        occurrences: rawOccurrences.map((occ) => ({
          sectionKey: occ.sectionKey,
          surroundingContext: occ.surroundingContext,
        })),
        nonStandardUsage: raw.nonStandardUsage,
      });

      definitions.push({
        term: raw.term,
        slug: raw.slug,
        description: raw.term, // Placeholder — global definitions generated separately
        type: "text",
        occurrences: rawOccurrences.map((occ) => {
          const count = (slugCounts.get(raw.slug) || 0) + 1;
          slugCounts.set(raw.slug, count);
          const anchorId = count === 1 ? `def-${raw.slug}` : `def-${raw.slug}-${count}`;
          return {
            sectionKey: occ.sectionKey,
            inContext: (occ.inContext || "").replace(/^["']|["']$/g, ""), // strip quotes if model wraps them
            anchorId,
          };
        }),
      });
    }

    console.log(`    Batch: Generated ${definitions.reduce((n, d) => n + d.occurrences.length, 0)} in-context definitions`);

    // Insert [term](#anchor) links in code (no AI call) — all sections in the batch
    const annotatedSections = annotateLinks(sections, definitions);
    console.log(`    Batch: Annotated ${annotatedSections.length} sections (code-side link insertion)`);

    // Drop occurrences that received no link (e.g. a bare term recorded where
    // only its compound phrase appears), so the Convex write stays consistent
    // with the annotated text and verifyLinks stays clean.
    const {
      definitions: linkedDefinitions,
      droppedOccurrences,
      droppedDefinitions,
    } = dropUnlinkedOccurrences(annotatedSections, definitions);
    if (droppedOccurrences > 0) {
      console.log(
        `    Batch: Dropped ${droppedOccurrences} unlinked occurrence(s)` +
          (droppedDefinitions > 0
            ? ` and ${droppedDefinitions} definition(s) with no links`
            : ""),
      );
    }
    const survivingSlugs = new Set(linkedDefinitions.map((d) => d.slug));
    const linkedTerms = terms.filter((t) => survivingSlugs.has(t.slug));

    return { terms: linkedTerms, definitions: linkedDefinitions, annotatedSections };
  }

  async suggestVideoMatches(
    sections: Array<{ sectionKey: string; title: string; description: string }>,
    videoStyles: Array<{
      style: string;
      category: string;
      description?: string;
    }>,
  ): Promise<VideoMatch[]> {
    if (videoStyles.length === 0) return [];

    const sectionList = sections
      .map((s) => `- ${s.sectionKey}: "${s.title}" — ${s.description}`)
      .join("\n");

    // Group styles by category for a cleaner prompt
    const byCategory = new Map<string, Array<{ style: string; description?: string }>>();
    for (const vs of videoStyles) {
      const list = byCategory.get(vs.category) || [];
      list.push({ style: vs.style, description: vs.description });
      byCategory.set(vs.category, list);
    }
    const videoStyleList = Array.from(byCategory.entries())
      .map(([cat, styles]) => {
        const items = styles
          .map((s) => `  - ${cat}/${s.style}${s.description ? `: ${s.description}` : ""}`)
          .join("\n");
        return `${cat}:\n${items}`;
      })
      .join("\n\n");

    const prompt = interpolate(SUGGEST_VIDEO_MATCHES.template, {
      sectionList,
      videoStyleList,
    });
    const { result } = await runQuery(prompt, {
      label: "video",
      effort: "low",
      persistSession: false,
    });

    return extractJsonArray(result) as VideoMatch[];
  }
}
