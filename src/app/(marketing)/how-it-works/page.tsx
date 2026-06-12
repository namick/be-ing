import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "How it works",
  description:
    "What a gloss is, how the free library works, and how Be-ing turns books you upload into glossed editions on your shelf.",
};

const UPLOAD_STEPS = [
  {
    numeral: "01",
    title: "Upload a book you own",
    body: "EPUB, PDF, or plain text — the common formats. Drop the file and Be-ing takes it from there.",
  },
  {
    numeral: "02",
    title: "Be-ing reads it",
    body: "The whole book, chapter by chapter, finding the load-bearing terms — the words that would otherwise send you to a dictionary.",
  },
  {
    numeral: "03",
    title: "Glosses are written",
    body: "Each term gets a definition written against this book's argument, not a general one borrowed from somewhere else.",
  },
  {
    numeral: "04",
    title: "It appears on your shelf",
    body: "Ready to read, with the full margin apparatus. Your highlights and notes work the same as in the library.",
  },
];

const READING_FEATURES = [
  {
    title: "Glosses in the margin",
    body: "Tap a marked term and its gloss appears beside the text. Tap back into the book; your place never moves.",
  },
  {
    title: "Highlights and notes",
    body: "Mark passages and keep notes alongside them, the way you would in a margin — except legible, and searchable later.",
  },
  {
    title: "Share a passage",
    body: "Send any passage to someone by link, glosses included, so the person you send it to can actually read it.",
  },
  {
    title: "Ambient backdrops",
    body: "Optional video backdrops sit quietly behind the text. Some readers like the company; some turn them off. Both are right.",
  },
];

const FAQ = [
  {
    question: "What formats can I upload?",
    answer:
      "EPUB, PDF, and plain text. EPUB works best because it keeps the book's structure intact; PDFs and plain text are read and structured as part of processing.",
  },
  {
    question: "Is the free library really free?",
    answer:
      "Yes. The books are public domain, and once a book is glossed the work serves every reader who comes after. There is no trial and nothing to cancel.",
  },
  {
    question: "How long does glossing take?",
    answer:
      "Most books are ready within hours. Long books take longer — glossing happens chapter by chapter, and careful beats fast. Your shelf shows progress while it works, and the book opens as soon as it's done.",
  },
  {
    question: "Do you sell my books or data?",
    answer:
      "No. Books you upload stay private to your shelf, we use them only to write your glosses, and we don't sell your data to anyone.",
  },
  {
    question: "Do I need to pay to read?",
    answer:
      "No. The public-domain library is the free plan, in full. Paying — once Patron opens — only adds the ability to upload books you own.",
  },
];

export default function HowItWorksPage() {
  return (
    <>
      {/* ---- Header ---- */}
      <section className="mx-auto max-w-6xl px-6 pb-16 pt-16 sm:pt-24">
        <div className="max-w-2xl">
          <p className="eyebrow">
            <span className="text-rubric">※</span> How it works
          </p>
          <h1 className="mt-5 font-serif text-4xl font-medium leading-[1.05] tracking-tight text-ink sm:text-5xl">
            A gloss for every hard word.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-muted">
            Be-ing is a reading room for difficult books. This page explains
            the apparatus: what a gloss is, where the books come from, and
            what happens between uploading a book and reading it.
          </p>
        </div>
      </section>

      {/* ---- The gloss ---- */}
      <section className="border-t border-line">
        <div className="mx-auto max-w-6xl px-6 py-16 sm:py-20 lg:grid lg:grid-cols-[11rem_1fr] lg:gap-10">
          <p className="eyebrow lg:pt-2">
            <span className="text-rubric">†</span> The gloss
          </p>
          <div className="mt-8 lg:mt-0">
            <h2 className="font-serif text-3xl font-medium tracking-tight text-ink sm:text-4xl">
              A definition written for the page it sits on.
            </h2>
            <div className="mt-6 max-w-2xl space-y-5 text-[1.0625rem] leading-relaxed text-ink-muted">
              <p>
                A gloss is a short definition written for one term in one
                book. Not what the word usually means — what it means here,
                inside this author&rsquo;s argument.
              </p>
              <p>
                Generic dictionaries fail at exactly this point. Look up{" "}
                <em>substance</em> and you get matter, material, the stuff of
                a thing; in Spinoza&rsquo;s <em>Ethics</em>, substance is that
                which exists through itself alone, and the whole book turns on
                the difference. <em>Dasein</em> gets rendered as
                &ldquo;existence,&rdquo; which loses everything Heidegger
                built the word to carry. <em>A priori</em> has a dictionary
                meaning and a Kantian meaning, and only one of them helps you
                read the <em>Critique</em>.
              </p>
              <p>
                So every book on Be-ing gets its own glossary, term by term,
                written against the text itself. The same word can carry
                different glosses in different books, because it means
                different things in them.
              </p>
            </div>

            {/* Static specimen — a glossed line and its margin note */}
            <figure className="mt-10 max-w-2xl overflow-hidden rounded-md border border-line bg-sheet">
              <figcaption className="border-b border-line px-6 py-3 font-mono text-[0.625rem] uppercase tracking-[0.16em] text-ink-muted sm:px-8">
                Kant — <span className="italic normal-case">Critique of Pure Reason</span>,
                Introduction
              </figcaption>
              <div className="px-6 py-7 sm:px-8">
                <p className="text-[1.0625rem] leading-[1.8] text-ink">
                  &hellip;we shall understand by{" "}
                  <span className="gloss-term" data-active="true">
                    a priori
                  </span>{" "}
                  knowledge, not knowledge independent of this or that
                  experience, but knowledge absolutely independent of all
                  experience.
                </p>
              </div>
              <div className="border-t border-line bg-vellum/60 px-6 py-5 sm:px-8">
                <p className="font-mono text-[0.625rem] uppercase tracking-[0.16em] text-ink-faint">
                  <span className="text-rubric">※</span> Gloss
                </p>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                  <span className="font-medium text-ink">a priori</span> —
                  known independently of all experience. Not &ldquo;learned
                  earlier&rdquo;: Kant is asking whether any knowledge owes
                  nothing to experience at all, and the whole{" "}
                  <em>Critique</em> is the test.
                </p>
              </div>
            </figure>
          </div>
        </div>
      </section>

      {/* ---- The library ---- */}
      <section className="border-t border-line bg-vellum/40">
        <div className="mx-auto max-w-6xl px-6 py-16 sm:py-20 lg:grid lg:grid-cols-[11rem_1fr] lg:gap-10">
          <p className="eyebrow lg:pt-2">
            <span className="text-rubric">§</span> The library
          </p>
          <div className="mt-8 lg:mt-0">
            <h2 className="font-serif text-3xl font-medium tracking-tight text-ink sm:text-4xl">
              The canon, glossed and free.
            </h2>
            <div className="mt-6 max-w-2xl space-y-5 text-[1.0625rem] leading-relaxed text-ink-muted">
              <p>
                The library is built from public-domain books — the{" "}
                <em>Ethics</em>, the <em>Critique of Pure Reason</em>, the{" "}
                <em>Meditations</em>, the Stoics — each one fully glossed
                before it reaches the shelf. Reading them costs nothing and
                always will.
              </p>
              <p>
                Browse by era, school, or region, or start from a collection —
                a shelf of related books that belong together. Every book in
                the library carries the full margin apparatus.
              </p>
            </div>
            <Link href="/browse" className="btn btn-outline mt-8">
              Browse the library
            </Link>
          </div>
        </div>
      </section>

      {/* ---- Your own books ---- */}
      <section className="border-t border-line">
        <div className="mx-auto max-w-6xl px-6 py-16 sm:py-20 lg:grid lg:grid-cols-[11rem_1fr] lg:gap-10">
          <p className="eyebrow lg:pt-2">
            <span className="text-rubric">‡</span> Your own books
          </p>
          <div className="mt-8 lg:mt-0">
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
              <h2 className="font-serif text-3xl font-medium tracking-tight text-ink sm:text-4xl">
                From a file you own to a glossed edition.
              </h2>
              <span className="font-mono text-[0.625rem] uppercase tracking-[0.14em] text-rubric">
                Patron · Coming soon
              </span>
            </div>
            <ol className="mt-10 max-w-2xl space-y-8">
              {UPLOAD_STEPS.map((step) => (
                <li
                  key={step.numeral}
                  className="grid grid-cols-[2.5rem_1fr] gap-2"
                >
                  <span className="pt-1 font-mono text-xs text-rubric">
                    {step.numeral}
                  </span>
                  <div>
                    <h3 className="font-serif text-xl font-medium tracking-tight text-ink">
                      {step.title}
                    </h3>
                    <p className="mt-2 text-[0.9375rem] leading-relaxed text-ink-muted">
                      {step.body}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="mt-10 max-w-2xl space-y-5 text-[1.0625rem] leading-relaxed text-ink-muted">
              <p>
                Processing takes a little while for long books — glossing
                happens chapter by chapter, and your shelf shows progress as
                it goes.
              </p>
              <p>
                Uploading is part of the Patron plan, a small monthly amount.
                Billing isn&rsquo;t live yet;{" "}
                <Link
                  href="/pricing"
                  className="text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-rubric"
                >
                  see pricing
                </Link>{" "}
                for what it will include.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ---- While you read ---- */}
      <section className="border-t border-line bg-vellum/40">
        <div className="mx-auto max-w-6xl px-6 py-16 sm:py-20 lg:grid lg:grid-cols-[11rem_1fr] lg:gap-10">
          <p className="eyebrow lg:pt-2">
            <span className="text-rubric">¶</span> While you read
          </p>
          <div className="mt-8 lg:mt-0">
            <h2 className="font-serif text-3xl font-medium tracking-tight text-ink sm:text-4xl">
              Everything stays on the page.
            </h2>
            <div className="mt-10 grid max-w-3xl gap-x-12 gap-y-10 sm:grid-cols-2">
              {READING_FEATURES.map((feature) => (
                <div key={feature.title}>
                  <h3 className="font-serif text-xl font-medium tracking-tight text-ink">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-[0.9375rem] leading-relaxed text-ink-muted">
                    {feature.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ---- FAQ ---- */}
      <section className="border-t border-line">
        <div className="mx-auto max-w-6xl px-6 py-16 sm:py-20 lg:grid lg:grid-cols-[11rem_1fr] lg:gap-10">
          <p className="eyebrow lg:pt-2">
            <span className="text-rubric">※</span> Questions
          </p>
          <div className="mt-8 max-w-2xl lg:mt-0">
            <h2 className="font-serif text-3xl font-medium tracking-tight text-ink sm:text-4xl">
              Common questions.
            </h2>
            <div className="mt-8 border-b border-line">
              {FAQ.map((item) => (
                <details key={item.question} className="group border-t border-line">
                  <summary className="flex cursor-pointer list-none items-baseline justify-between gap-4 py-5 font-serif text-lg font-medium text-ink [&::-webkit-details-marker]:hidden">
                    {item.question}
                    <span
                      className="font-mono text-base text-rubric transition-transform duration-150 group-open:rotate-45"
                      aria-hidden="true"
                    >
                      +
                    </span>
                  </summary>
                  <p className="pb-6 text-[0.9375rem] leading-relaxed text-ink-muted">
                    {item.answer}
                  </p>
                </details>
              ))}
            </div>
            <div className="mt-10 flex flex-wrap items-center gap-4">
              <Link href="/sign-up" className="btn btn-primary">
                Start reading free
              </Link>
              <Link href="/browse" className="btn btn-outline">
                Browse the library
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
