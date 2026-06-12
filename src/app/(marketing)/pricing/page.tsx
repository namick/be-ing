import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Reader is free forever — the full public-domain library, glossed. Patron, coming soon, adds books you upload in EPUB, PDF, or plain text.",
};

const READER_FEATURES = [
  "The full public-domain library",
  "Every book glossed, cover to cover",
  "Highlights and notes",
  "Share passages by link",
];

const PATRON_FEATURES = [
  "Everything in Reader",
  "Upload books you own",
  "EPUB, PDF, and plain text",
  "Glossed and on your shelf within hours",
];

const FAQ = [
  {
    question: "When does Patron open?",
    answer:
      "Billing isn't built yet, and we won't take money before it is. Readers with free accounts will be invited first, so the best way to be early is to start reading now.",
  },
  {
    question: "What will Patron cost?",
    answer:
      "A small monthly amount. The final number will be published when billing opens — before anyone is charged, not after.",
  },
  {
    question: "Will Reader always be free?",
    answer:
      "Yes. The library is public domain, and a gloss written once serves every reader who comes after. Free isn't a trial here.",
  },
  {
    question: "Do I need a card to sign up?",
    answer: "No. An account is free, and there is nothing to buy yet.",
  },
];

export default function PricingPage() {
  return (
    <>
      {/* ---- Header ---- */}
      <section className="mx-auto max-w-6xl px-6 pb-16 pt-16 sm:pt-24">
        <div className="max-w-2xl">
          <p className="eyebrow">
            <span className="text-rubric">‡</span> Pricing
          </p>
          <h1 className="mt-5 font-serif text-4xl font-medium leading-[1.05] tracking-tight text-ink sm:text-5xl">
            Two ways to read.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-muted">
            The library is free for everyone, with every gloss included.
            Patron adds books you own — once billing opens.
          </p>
        </div>
      </section>

      {/* ---- Plans ---- */}
      <section className="border-t border-line bg-vellum/40">
        <div className="mx-auto max-w-6xl px-6 py-16 sm:py-20">
          <div className="grid gap-5 md:grid-cols-2">
            {/* Reader */}
            <div className="flex flex-col rounded-md border border-line bg-sheet p-8">
              <h2 className="font-serif text-2xl font-medium tracking-tight text-ink">
                Reader
              </h2>
              <p className="mt-1 font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-faint">
                Free, forever
              </p>
              <ul className="mt-6 space-y-3 border-t border-line pt-6">
                {READER_FEATURES.map((feature) => (
                  <li
                    key={feature}
                    className="flex gap-3 text-[0.9375rem] leading-relaxed text-ink-muted"
                  >
                    <span className="text-rubric" aria-hidden="true">
                      †
                    </span>
                    {feature}
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-8">
                <Link href="/sign-up" className="btn btn-primary">
                  Start reading free
                </Link>
              </div>
            </div>

            {/* Patron */}
            <div className="flex flex-col rounded-md border border-line bg-sheet p-8">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h2 className="font-serif text-2xl font-medium tracking-tight text-ink">
                  Patron
                </h2>
                <span className="font-mono text-[0.625rem] uppercase tracking-[0.14em] text-rubric">
                  Coming soon
                </span>
              </div>
              <p className="mt-1 font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-faint">
                A small monthly amount — final price when billing opens
              </p>
              <ul className="mt-6 space-y-3 border-t border-line pt-6">
                {PATRON_FEATURES.map((feature) => (
                  <li
                    key={feature}
                    className="flex gap-3 text-[0.9375rem] leading-relaxed text-ink-muted"
                  >
                    <span className="text-rubric" aria-hidden="true">
                      †
                    </span>
                    {feature}
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-8">
                <Link href="/sign-up" className="btn btn-outline">
                  Get a free account
                </Link>
                <p className="mt-3 font-mono text-[0.625rem] uppercase tracking-[0.14em] text-ink-faint">
                  Patron opens to existing readers first.
                </p>
              </div>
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
              Plain answers.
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
            <p className="mt-10 text-[1.0625rem] leading-relaxed text-ink-muted">
              Wondering how the glossing itself works?{" "}
              <Link
                href="/how-it-works"
                className="text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-rubric"
              >
                How it works
              </Link>{" "}
              walks through the whole apparatus.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
