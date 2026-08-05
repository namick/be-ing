import { mutation } from "./_generated/server";

// Demo seed content.
//
// Source text: Plato, "Theaetetus", trans. Benjamin Jowett — public domain.
// Project Gutenberg eBook #1726 (https://www.gutenberg.org/ebooks/1726).
// Quoted passages below are verbatim from that edition; definitions and
// in-context glosses are original editorial commentary written for this app.
//
// Keep this seed on public-domain sources only — it ships in the repo.

export const seedDemoContent = mutation({
  args: {},
  handler: async (ctx) => {
    // Check if book already exists
    const existing = await ctx.db
      .query("books")
      .withIndex("by_slug", (q) => q.eq("slug", "theaetetus"))
      .first();
    if (existing) {
      return { status: "skipped", message: "Book already exists" };
    }

    // 1. Create the book
    const bookId = await ctx.db.insert("books", {
      title: "Theaetetus",
      author: "Plato",
      slug: "theaetetus",
      description:
        "A dialogue on the nature of knowledge, in which Socrates questions the young mathematician Theaetetus and describes his own art as midwifery of ideas.",
      visibility: "public",
      ownerId: "seed",
      status: "published",
      era: "Ancient",
      region: "Western",
      school: "Platonist",
      topics: ["Epistemology", "Metaphysics", "Dialectic"],
      structureType: "dialogues",
      divisionLabel: "Dialogue",
      translator: "Benjamin Jowett",
      sourceUrl: "https://www.gutenberg.org/ebooks/1726",
      sourceId: "1726",
    });

    // 2. Create the chapter
    const chapterId = await ctx.db.insert("chapters", {
      bookId,
      title: "Wonder and the Midwife",
      slug: "wonder-and-the-midwife",
      order: 1,
      status: "published",
      chapterType: "content",
    });

    // 3. Create sections
    const section1Id = await ctx.db.insert("sections", {
      chapterId,
      sectionKey: "philosophy-begins-in-wonder",
      title: "Philosophy Begins in Wonder",
      description:
        "Socrates identifies Theaetetus's perplexity as the mark of a philosopher.",
      markdownContent:
        "**THEAETETUS:** I am often perplexed and amazed, [Socrates](#def-socrates), by these difficulties.\n\n**SOCRATES:** That is because you are a [philosopher](#def-philosopher), for philosophy begins in [wonder](#def-wonder), and Iris is the child of [Thaumas](#def-thaumas).",
      order: 0,
    });

    const section2Id = await ctx.db.insert("sections", {
      chapterId,
      sectionKey: "the-barren-midwife",
      title: "The Barren Midwife",
      description:
        "Socrates disclaims wisdom of his own and casts himself as an attendant at the birth of other minds' ideas.",
      markdownContent:
        "Like the midwives, who are 'past bearing children,' he too can have no offspring—the God will not allow him to bring anything into the world of his own. He has no [wisdom](#def-wisdom) of his own; the art he practises is [maieutics](#def-maieutics), and its whole object is another's [aporia](#def-aporia).",
      order: 1,
    });

    const section3Id = await ctx.db.insert("sections", {
      chapterId,
      sectionKey: "delivering-the-idea",
      title: "Delivering the Idea",
      description:
        "The method: knowledge is not transmitted but drawn out, and tested once born.",
      markdownContent:
        "\"I and the god only assist in bringing their ideas to the birth.\" The work of [dialectic](#def-dialectic) is not to hand over doctrine but to deliver it, and then to ask whether what has been born is a true child or a wind-egg — which is why [epistemology](#def-epistemology) begins here, with the question of what [knowledge](#def-knowledge) is at all.",
      order: 2,
    });

    // 4. Create definitions
    const defWonder = await ctx.db.insert("definitions", {
      term: "Wonder",
      slug: "wonder",
      description:
        "In philosophy, wonder (Greek: thaumazein) is the fundamental experience of astonishment at the existence of anything at all. It is not mere curiosity but a profound sense of mystery before being itself — traditionally regarded as the origin of philosophical inquiry.",
      type: "text",
      bookId,
    });

    const defSocrates = await ctx.db.insert("definitions", {
      term: "Socrates",
      slug: "socrates",
      description:
        "Athenian philosopher (c. 470–399 BCE) who wrote nothing himself and is known through the dialogues of Plato and Xenophon. His method of questioning — professing ignorance while examining the claims of others — gave its name to Socratic inquiry.",
      type: "text",
      bookId,
    });

    const defPhilosopher = await ctx.db.insert("definitions", {
      term: "Philosopher",
      slug: "philosopher",
      description:
        "Literally a 'lover of wisdom' (Greek: philosophos). In Plato's usage the word marks not a profession or a body of doctrine but a disposition — the willingness to be perplexed by what others take for settled.",
      type: "text",
      bookId,
    });

    const defThaumas = await ctx.db.insert("definitions", {
      term: "Thaumas",
      slug: "thaumas",
      description:
        "In Greek myth, a sea god whose name derives from thauma, 'wonder.' His daughter Iris is the rainbow and the messenger of the gods. Socrates' remark is a pun: wonder is the parent of the messenger, and so of philosophy's link between earth and heaven.",
      type: "text",
      bookId,
    });

    const defWisdom = await ctx.db.insert("definitions", {
      term: "Wisdom",
      slug: "wisdom",
      description:
        "Greek sophia — knowledge of the highest things, as distinct from technical skill or accumulated information. Socrates' disclaimer of wisdom is central to his method: the inquiry can only proceed if the questioner is not already in possession of the answer.",
      type: "text",
      bookId,
    });

    const defMaieutics = await ctx.db.insert("definitions", {
      term: "Maieutics",
      slug: "maieutics",
      description:
        "The 'midwife' method (Greek: maieutikos, of midwifery). Socrates' claim that he does not teach but delivers — drawing latent understanding out of his interlocutor and then testing whether what emerges can survive examination.",
      type: "text",
      bookId,
    });

    const defAporia = await ctx.db.insert("definitions", {
      term: "Aporia",
      slug: "aporia",
      description:
        "A state of puzzlement or impasse (Greek: aporia, 'without passage'). In the Platonic dialogues aporia is not failure but the productive moment — the collapse of a confident answer, which is the precondition for genuine inquiry.",
      type: "text",
      bookId,
    });

    const defDialectic = await ctx.db.insert("definitions", {
      term: "Dialectic",
      slug: "dialectic",
      description:
        "Reasoning conducted through question and answer between persons, rather than by continuous exposition. For Plato it is the characteristic form of philosophical work, and the reason his philosophy is written as dialogue rather than treatise.",
      type: "text",
      bookId,
    });

    const defEpistemology = await ctx.db.insert("definitions", {
      term: "Epistemology",
      slug: "epistemology",
      description:
        "The branch of philosophy concerned with knowledge — what it is, how it is acquired, and how it differs from mere true belief. The Theaetetus is among its founding texts: it asks the question directly and reaches no settled answer.",
      type: "text",
      bookId,
    });

    const defKnowledge = await ctx.db.insert("definitions", {
      term: "Knowledge",
      slug: "knowledge",
      description:
        "Greek episteme. The dialogue tests three candidate definitions — knowledge as perception, as true belief, and as true belief with an account — and finds each wanting, ending in aporia rather than doctrine.",
      type: "text",
      bookId,
    });

    // 5. Create definition occurrences
    await ctx.db.insert("definitionOccurrences", {
      definitionId: defSocrates,
      sectionId: section1Id,
      anchorId: "def-socrates",
      inContext:
        "Theaetetus addresses Socrates directly, reporting his own confusion — the admission that sets the whole dialogue in motion.",
    });

    await ctx.db.insert("definitionOccurrences", {
      definitionId: defPhilosopher,
      sectionId: section1Id,
      anchorId: "def-philosopher",
      inContext:
        "Socrates reclassifies what Theaetetus experiences as a defect: being perplexed is not a sign that he is bad at thinking, but the thing that makes him a philosopher at all.",
    });

    await ctx.db.insert("definitionOccurrences", {
      definitionId: defWonder,
      sectionId: section1Id,
      anchorId: "def-wonder",
      inContext:
        "Wonder here is not idle curiosity but thaumazein — astonishment at what is ordinarily passed over, which Plato identifies as the starting point of all genuine inquiry.",
    });

    await ctx.db.insert("definitionOccurrences", {
      definitionId: defThaumas,
      sectionId: section1Id,
      anchorId: "def-thaumas",
      inContext:
        "The mythological pun completes the thought: Iris, the messenger, is born of Thaumas, wonder — so philosophy descends from astonishment rather than from certainty.",
    });

    await ctx.db.insert("definitionOccurrences", {
      definitionId: defWisdom,
      sectionId: section2Id,
      anchorId: "def-wisdom",
      inContext:
        "Socrates' disclaimer is methodological, not modest: if he possessed the wisdom in question there would be nothing for Theaetetus to give birth to.",
    });

    await ctx.db.insert("definitionOccurrences", {
      definitionId: defMaieutics,
      sectionId: section2Id,
      anchorId: "def-maieutics",
      inContext:
        "The midwife image gives the dialogue its method — Socrates produces nothing himself, and his barrenness is precisely what qualifies him to attend the births of others.",
    });

    await ctx.db.insert("definitionOccurrences", {
      definitionId: defAporia,
      sectionId: section2Id,
      anchorId: "def-aporia",
      inContext:
        "The impasse is the object of the exercise: Socrates works to produce perplexity in his interlocutor, because a confident answer cannot be examined.",
    });

    await ctx.db.insert("definitionOccurrences", {
      definitionId: defDialectic,
      sectionId: section3Id,
      anchorId: "def-dialectic",
      inContext:
        "Dialectic is why the text is a conversation and not a lecture — the reasoning has to be performed between two people for the delivery to happen at all.",
    });

    await ctx.db.insert("definitionOccurrences", {
      definitionId: defEpistemology,
      sectionId: section3Id,
      anchorId: "def-epistemology",
      inContext:
        "The dialogue's guiding question — what is knowledge? — is posed here in its bare form, and the Theaetetus is the text in which that question becomes a discipline.",
    });

    await ctx.db.insert("definitionOccurrences", {
      definitionId: defKnowledge,
      sectionId: section3Id,
      anchorId: "def-knowledge",
      inContext:
        "Knowledge is what the newborn idea is tested against; the dialogue's refusal to settle on a definition is itself the lesson.",
    });

    return { status: "seeded", bookId, chapterId };
  },
});
