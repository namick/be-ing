import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/** Resume point for a walk over an `order`-indexed table. See convex/stats.ts. */
const orderCursor = v.object({
  order: v.union(v.number(), v.null()),
  skip: v.number(),
});

export default defineSchema({
  books: defineTable({
    title: v.string(),
    subtitle: v.optional(v.string()),
    author: v.string(),
    slug: v.string(),
    description: v.optional(v.string()),
    coverImageId: v.optional(v.id("_storage")),
    era: v.optional(v.string()),
    region: v.optional(v.string()),
    school: v.optional(v.string()),
    topics: v.optional(v.array(v.string())),
    visibility: v.union(v.literal("public"), v.literal("private")),
    ownerId: v.string(),
    status: v.union(
      v.literal("draft"),
      v.literal("processing"),
      v.literal("review"),
      v.literal("published"),
    ),
    // Work structure classification
    structureType: v.optional(
      v.union(
        v.literal("chapters"),
        v.literal("books"),
        v.literal("dialogues"),
        v.literal("letters"),
        v.literal("meditations"),
        v.literal("aphorisms"),
        v.literal("propositions"),
        v.literal("continuous"),
      ),
    ),
    divisionLabel: v.optional(v.string()), // UI label: "Chapter", "Book", "Letter", etc.
    // Import provenance
    sourceUrl: v.optional(v.string()),
    sourceId: v.optional(v.string()), // e.g., Gutenberg ID
    yearPublished: v.optional(v.number()),
    translator: v.optional(v.string()),
    // Cached stats (updated by recalculateBookStats)
    stats: v.optional(
      v.object({
        chapterCount: v.number(),
        contentChapterCount: v.number(),
        completedChapterCount: v.optional(v.number()),
        sectionCount: v.number(),
        completedSectionCount: v.number(),
        definitionCount: v.number(),
        definedCount: v.number(),
      }),
    ),
  })
    .index("by_slug", ["slug"])
    .index("by_owner", ["ownerId"])
    .index("by_visibility_status", ["visibility", "status"])
    .index("by_sourceId", ["sourceId"])
    .searchIndex("search_books", {
      searchField: "title",
      filterFields: ["visibility", "status", "era", "region", "school"],
    }),

  chapters: defineTable({
    bookId: v.id("books"),
    title: v.string(),
    slug: v.string(),
    order: v.number(),
    rawText: v.optional(v.string()),
    status: v.union(
      v.literal("draft"),
      v.literal("processing"),
      v.literal("review"),
      v.literal("published"),
    ),
    // Distinguishes main content from supplementary material
    chapterType: v.optional(
      v.union(
        v.literal("content"),
        v.literal("frontmatter"),
        v.literal("backmatter"),
      ),
    ),
  })
    .index("by_book_order", ["bookId", "order"])
    .index("by_book_slug", ["bookId", "slug"]),

  sections: defineTable({
    chapterId: v.id("chapters"),
    sectionKey: v.string(),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    markdownContent: v.string(),
    order: v.number(),
    videoStyle: v.optional(v.string()), // e.g. "metaphysics/ground-of-being"
    aiSuggestedVideoStyle: v.optional(v.string()),
    // Cached stats (updated by recalculateBookStats)
    definitionCount: v.optional(v.number()),
    definedCount: v.optional(v.number()),
  }).index("by_chapter_order", ["chapterId", "order"]),

  definitions: defineTable({
    term: v.string(),
    slug: v.string(),
    description: v.string(),
    type: v.union(v.literal("text"), v.literal("image")),
    imageSrc: v.optional(v.string()),
    sepUrl: v.optional(v.string()),
    // null/undefined = global definition shared across all books
    // set = private definition scoped to a user's book
    bookId: v.optional(v.id("books")),
    ownerId: v.optional(v.string()),
  })
    .index("by_slug", ["slug"])
    .index("by_book", ["bookId"])
    .searchIndex("search_definitions", {
      searchField: "term",
      filterFields: ["bookId"],
    }),

  definitionOccurrences: defineTable({
    definitionId: v.id("definitions"),
    sectionId: v.id("sections"),
    inContext: v.string(),
    anchorId: v.string(),
    order: v.optional(v.number()),
  })
    .index("by_section", ["sectionId"])
    .index("by_definition", ["definitionId"])
    .index("by_anchor", ["anchorId"]),

  videoStyles: defineTable({
    category: v.string(),
    slug: v.string(),
    displayName: v.string(),
  })
    .index("by_category", ["category"])
    .index("by_category_slug", ["category", "slug"]),

  videoPrompts: defineTable({
    styleId: v.id("videoStyles"),
    promptText: v.string(),
  }).index("by_style", ["styleId"]),

  videos: defineTable({
    title: v.string(),
    style: v.string(), // e.g. "ground-of-being" — kept for backwards compat
    storageId: v.optional(v.id("_storage")),
    url: v.string(),
    tags: v.array(v.string()),
    category: v.string(), // e.g. "metaphysics" — kept for backwards compat
    description: v.optional(v.string()), // kept for backwards compat
    durationSeconds: v.optional(v.number()),
    uploadedBy: v.string(),
    styleId: v.optional(v.id("videoStyles")),
    promptId: v.optional(v.id("videoPrompts")),
    disabled: v.optional(v.boolean()),
  })
    .index("by_category", ["category"])
    .index("by_style", ["category", "style"])
    .index("by_style_id", ["styleId"])
    .index("by_prompt", ["promptId"])
    .searchIndex("search_videos", {
      searchField: "description",
      filterFields: ["category"],
    }),

  highlights: defineTable({
    userId: v.string(),
    sectionId: v.id("sections"),
    startOffset: v.number(),
    endOffset: v.number(),
    highlightedText: v.string(),
    note: v.optional(v.string()),
    color: v.optional(v.string()),
    isPublic: v.boolean(),
  })
    .index("by_user_section", ["userId", "sectionId"])
    .index("by_section", ["sectionId"])
    .index("by_user", ["userId"]),

  sharedReadings: defineTable({
    userId: v.string(),
    bookId: v.id("books"),
    shareToken: v.string(),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    highlightIds: v.array(v.id("highlights")),
  })
    .index("by_token", ["shareToken"])
    .index("by_user", ["userId"]),

  collections: defineTable({
    title: v.string(),
    slug: v.string(),
    description: v.string(),
    coverImageId: v.optional(v.id("_storage")),
    bookIds: v.array(v.id("books")),
    curatedBy: v.string(),
    isPublished: v.boolean(),
  })
    .index("by_slug", ["slug"])
    .index("by_published", ["isPublished"]),

  bookReviews: defineTable({
    bookId: v.id("books"),
    reviewText: v.string(),
    score: v.string(),
    reviewedAt: v.number(),
  }).index("by_book", ["bookId"]),

  processingJobs: defineTable({
    chapterId: v.id("chapters"),
    status: v.union(
      v.literal("pending"),
      v.literal("splitting"),
      v.literal("annotating"),
      v.literal("matching_videos"),
      v.literal("completed"),
      v.literal("failed"),
    ),
    provider: v.optional(v.string()),
    error: v.optional(v.string()),
    startedAt: v.optional(v.number()),
    completedAt: v.optional(v.number()),
    requestedBy: v.string(),
  })
    .index("by_chapter", ["chapterId"])
    .index("by_status", ["status"]),

  // Resumable state for a book's stats recalculation. One row per in-flight
  // book; deleted when the job finishes. See convex/stats.ts.
  statsJobs: defineTable({
    bookId: v.id("books"),
    // Cursors into chapters (book-wide) and sections (within pendingChapterId).
    // `order` is the index position reached, null to start from the beginning;
    // `skip` is how many documents sharing that order have been handled.
    chapterCursor: orderCursor,
    sectionCursor: orderCursor,
    // Chapter whose sections are only partly counted. Its "completed" flag is
    // cached so resuming does not have to re-read the chapter document.
    pendingChapterId: v.optional(v.id("chapters")),
    pendingChapterCompleted: v.optional(v.boolean()),
    // Counts accumulated so far; copied onto the book by the final chunk.
    chapterCount: v.number(),
    contentChapterCount: v.number(),
    completedChapterCount: v.number(),
    sectionCount: v.number(),
    completedSectionCount: v.number(),
    // Set when another recalculation is requested while this job is running.
    // The job starts over rather than a second job running alongside it.
    restartRequested: v.boolean(),
    updatedAt: v.number(),
  }).index("by_book", ["bookId"]),

  // Definition ids a statsJob has already seen, with the subset that has a real
  // description. Sharded to stay well under Convex's array-length and document
  // size limits on books with many definitions.
  statsJobDefinitions: defineTable({
    jobId: v.id("statsJobs"),
    definitionIds: v.array(v.string()),
    definedIds: v.array(v.string()),
  }).index("by_job", ["jobId"]),

  benchmarkGroups: defineTable({
    label: v.string(),
    promptId: v.string(),
    inputKind: v.union(
      v.literal("chapter"),
      v.literal("book"),
      v.literal("fixture"),
    ),
    chapterId: v.optional(v.id("chapters")),
    bookId: v.optional(v.id("books")),
    fixtureId: v.optional(v.string()),
    createdBy: v.string(),
    status: v.union(
      v.literal("running"),
      v.literal("completed"),
      v.literal("failed"),
    ),
  }).index("by_creator", ["createdBy"]),

  benchmarkRuns: defineTable({
    groupId: v.id("benchmarkGroups"),
    provider: v.string(),
    model: v.string(),
    promptId: v.string(),
    fixtureId: v.optional(v.string()),
    status: v.union(
      v.literal("pending"),
      v.literal("running"),
      v.literal("completed"),
      v.literal("failed"),
    ),
    error: v.optional(v.string()),
    inputTokens: v.optional(v.number()),
    outputTokens: v.optional(v.number()),
    cacheReadTokens: v.optional(v.number()),
    cacheWriteTokens: v.optional(v.number()),
    reasoningTokens: v.optional(v.number()),
    totalTokens: v.optional(v.number()),
    turns: v.optional(v.number()),
    durationMs: v.optional(v.number()),
    reportedCostUsd: v.optional(v.number()),
    estCostUsd: v.optional(v.number()),
    promptChars: v.optional(v.number()),
    replyChars: v.optional(v.number()),
    grade: v.optional(v.number()),
    gradeNote: v.optional(v.string()),
  })
    .index("by_group", ["groupId"])
    .index("by_fixture", ["fixtureId"])
    .index("by_prompt", ["promptId"]),

  benchmarkRunTexts: defineTable({
    runId: v.id("benchmarkRuns"),
    promptText: v.string(),
    replyText: v.optional(v.string()),
  }).index("by_run", ["runId"]),

  benchmarkFixtures: defineTable({
    slug: v.string(), // stable, unique; equals legacy fixtureId
    promptId: v.string(), // the benchmark task/prompt this exercises
    suite: v.string(), // logical grouping
    label: v.string(), // human-readable label
    vars: v.record(v.string(), v.string()), // template variables (placeholder -> value)
    note: v.optional(v.string()),
    archived: v.optional(v.boolean()),
    createdBy: v.string(),
  })
    .index("by_slug", ["slug"])
    .index("by_prompt", ["promptId"])
    .index("by_suite", ["suite"]),
});
