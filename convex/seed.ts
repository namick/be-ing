import { mutation } from "./_generated/server";

export const seedHartContent = mutation({
  args: {},
  handler: async (ctx) => {
    // Check if book already exists
    const existing = await ctx.db
      .query("books")
      .withIndex("by_slug", (q) => q.eq("slug", "the-experience-of-god"))
      .first();
    if (existing) {
      return { status: "skipped", message: "Book already exists" };
    }

    // 1. Create the book
    const bookId = await ctx.db.insert("books", {
      title: "The Experience of God: Being, Consciousness, Bliss",
      author: "David Bentley Hart",
      slug: "the-experience-of-god",
      description:
        "A philosophical exploration of what 'God' means in the great theistic traditions.",
      visibility: "public",
      ownerId: "seed",
      status: "published",
      era: "Contemporary",
      region: "Western",
      school: "Christian",
      topics: ["Metaphysics", "Philosophy of Religion", "Ontology"],
    });

    // 2. Create the chapter
    const chapterId = await ctx.db.insert("chapters", {
      bookId,
      title: "Chapter 3.1: Wonder",
      slug: "chapter-3-1",
      order: 1,
      status: "published",
    });

    // 3. Create sections
    const section1Id = await ctx.db.insert("sections", {
      chapterId,
      sectionKey: "wonder-intro",
      title: "The Experience of Wonder",
      description:
        "Hart introduces the concept of wonder as the beginning and end of philosophy.",
      markdownContent:
        "The beginning of all philosophy, according to both [Plato](#def-plato) and [Aristotle](#def-aristotle), is [wonder](#def-wonder) — *thaumazein*. One might add that the end of all philosophy is also wonder; but, in between, the philosopher must take a long and arduous journey through the most demanding regions of thought.",
      order: 0,
    });

    const section2Id = await ctx.db.insert("sections", {
      chapterId,
      sectionKey: "childhood-wonder",
      title: "Childhood Wonder",
      description:
        "The natural openness of children to the mystery of existence.",
      markdownContent:
        "It may be that when we are small children, we are already given a brief encounter with the strangeness of [existence](#def-existence). We are trustingly open to the sheer inexplicable givenness of the world, with its [contingency](#def-contingency) and its mystery.",
      order: 1,
    });

    const section3Id = await ctx.db.insert("sections", {
      chapterId,
      sectionKey: "losing-wonder",
      title: "Losing Wonder",
      description: "How habit displaces our sense of wonder as we grow older.",
      markdownContent:
        "We allow habit to displace awe, [inevitability](#def-inevitability) to banish delight; we grow into adulthood and put away childish things. The world becomes a place of [pragmatic](#def-pragmatic) concerns rather than of [ontological](#def-ontological) astonishment.",
      order: 2,
    });

    // 4. Create definitions
    const defWonder = await ctx.db.insert("definitions", {
      term: "Wonder",
      slug: "wonder",
      description:
        "In philosophy, wonder (thaumazein) is the fundamental experience of astonishment at the existence of anything at all. It is not mere curiosity but a profound sense of mystery before being itself.",
      type: "text",
      bookId,
    });

    const defPlato = await ctx.db.insert("definitions", {
      term: "Plato",
      slug: "plato",
      description:
        "Ancient Greek philosopher (c. 428–348 BCE), student of Socrates, founder of the Academy in Athens. His dialogues explore justice, beauty, and the nature of reality through the Theory of Forms.",
      type: "text",
      bookId,
    });

    const defAristotle = await ctx.db.insert("definitions", {
      term: "Aristotle",
      slug: "aristotle",
      description:
        "Ancient Greek philosopher (384–322 BCE), student of Plato. He made foundational contributions to logic, metaphysics, ethics, and natural philosophy. His concept of the Unmoved Mover influenced centuries of theological thought.",
      type: "text",
      bookId,
    });

    const defExistence = await ctx.db.insert("definitions", {
      term: "Existence",
      slug: "existence",
      description:
        "The state of being real or actual. In classical metaphysics, existence is distinguished from essence — what a thing is versus that it is. The sheer fact that anything exists at all is the deepest mystery philosophy confronts.",
      type: "text",
      bookId,
    });

    const defContingency = await ctx.db.insert("definitions", {
      term: "Contingency",
      slug: "contingency",
      description:
        "The quality of being dependent on something else for existence. A contingent being does not contain within itself the reason for its own existence, and so could have failed to exist. This stands in contrast to necessary being.",
      type: "text",
      bookId,
    });

    const defInevitability = await ctx.db.insert("definitions", {
      term: "Inevitability",
      slug: "inevitability",
      description:
        "The quality of being certain to happen; the sense that things could not have been otherwise. Hart suggests this assumed inevitability is an illusion that blinds us to the radical contingency of existence.",
      type: "text",
      bookId,
    });

    const defPragmatic = await ctx.db.insert("definitions", {
      term: "Pragmatic",
      slug: "pragmatic",
      description:
        "Concerned with practical matters and results rather than with theory or abstract principles. Here Hart contrasts the pragmatic orientation of adult life with the ontological wonder of childhood.",
      type: "text",
      bookId,
    });

    const defOntological = await ctx.db.insert("definitions", {
      term: "Ontological",
      slug: "ontological",
      description:
        "Relating to ontology, the branch of metaphysics concerned with the nature and structure of being itself. Ontological astonishment is amazement not at any particular thing, but at the sheer fact of existence.",
      type: "text",
      bookId,
    });

    // 5. Create definition occurrences
    await ctx.db.insert("definitionOccurrences", {
      definitionId: defPlato,
      sectionId: section1Id,
      anchorId: "def-plato",
      inContext:
        "Hart opens by grounding his argument in the classical tradition, citing Plato alongside Aristotle as witnesses to wonder as the origin of philosophical inquiry.",
    });

    await ctx.db.insert("definitionOccurrences", {
      definitionId: defAristotle,
      sectionId: section1Id,
      anchorId: "def-aristotle",
      inContext:
        "Aristotle, like his teacher Plato, held that philosophy begins in wonder — a theme Hart draws on to show that the deepest questions are not merely academic but existential.",
    });

    await ctx.db.insert("definitionOccurrences", {
      definitionId: defWonder,
      sectionId: section1Id,
      anchorId: "def-wonder",
      inContext:
        "Wonder here is not idle curiosity but thaumazein — the Greek term for a profound astonishment at existence itself, which Hart identifies as both the origin and the destination of all genuine philosophy.",
    });

    await ctx.db.insert("definitionOccurrences", {
      definitionId: defExistence,
      sectionId: section2Id,
      anchorId: "def-existence",
      inContext:
        "Hart suggests that children naturally sense the strangeness of existence — the sheer fact that there is something rather than nothing — before habit dulls this awareness.",
    });

    await ctx.db.insert("definitionOccurrences", {
      definitionId: defContingency,
      sectionId: section2Id,
      anchorId: "def-contingency",
      inContext:
        "The contingency of the world — its radical dependence on something beyond itself — is something children may sense intuitively, before learning to take the world for granted.",
    });

    await ctx.db.insert("definitionOccurrences", {
      definitionId: defInevitability,
      sectionId: section3Id,
      anchorId: "def-inevitability",
      inContext:
        "We come to assume the world is simply inevitable — that it must be as it is — and this assumed inevitability blinds us to the wonder that anything exists at all.",
    });

    await ctx.db.insert("definitionOccurrences", {
      definitionId: defPragmatic,
      sectionId: section3Id,
      anchorId: "def-pragmatic",
      inContext:
        "Adulthood replaces wonder with pragmatic concern — we become occupied with practical affairs and lose sight of the deeper question of why there is a world at all.",
    });

    await ctx.db.insert("definitionOccurrences", {
      definitionId: defOntological,
      sectionId: section3Id,
      anchorId: "def-ontological",
      inContext:
        "Ontological astonishment — amazement at being itself — is what Hart believes we lose as we grow older, trading it for the comfort of treating the world as merely given.",
    });

    return { status: "seeded", bookId, chapterId };
  },
});
