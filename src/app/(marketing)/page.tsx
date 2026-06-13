"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Specimen } from "@/components/site/Specimen";
import { BookCard, BookCardSkeleton } from "@/components/site/BookCard";

const STEPS = [
  {
    mark: "*",
    title: "Choose a book",
    body: "Pick anything from the public-domain library — Spinoza, Kant, Nietzsche, the Stoics — or upload a book you own.",
  },
  {
    mark: "†",
    title: "We gloss it",
    body: "Every technical term gets a definition written for its context: what the word means here, in this argument, on this page.",
  },
  {
    mark: "‡",
    title: "Read without leaving the page",
    body: "Definitions sit in the margin, one tap away. No dictionary, no second tab, no losing your place mid-sentence.",
  },
];

export default function Home() {
  const featured = useQuery(api.library.getFeatured);

  return (
    <>
      {/* ---- Hero ---- */}
      <section className="mx-auto max-w-6xl px-6 pb-20 pt-16 sm:pt-24">
        <div className="max-w-2xl">
          <p className="eyebrow">
            <span className="text-rubric">※</span> A reading room for difficult
            books
          </p>
          <h1 className="mt-5 font-serif text-5xl font-medium leading-[1.05] tracking-tight text-ink sm:text-6xl">
            Read the hard books.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-muted">
            Be-ing glosses every technical term right where you read it — so
            the philosophy that used to read like another language finally
            reads like a book.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-4">
            <Link href="/sign-up" className="btn btn-primary">
              Start reading free
            </Link>
            <Link href="/browse" className="btn btn-outline">
              Browse the library
            </Link>
          </div>
        </div>

        <div className="mt-16">
          <Specimen />
        </div>
      </section>

      {/* ---- How it works ---- */}
      <section className="border-t border-line">
        <div className="mx-auto max-w-6xl px-6 py-20 lg:grid lg:grid-cols-[11rem_1fr] lg:gap-10">
          <p className="eyebrow lg:pt-2">
            <span className="text-rubric">¶</span> How it works
          </p>
          <div className="mt-8 grid gap-10 sm:grid-cols-3 lg:mt-0">
            {STEPS.map((step) => (
              <div key={step.title}>
                <span className="font-serif text-3xl text-rubric">
                  {step.mark}
                </span>
                <h2 className="mt-3 font-serif text-xl font-medium tracking-tight text-ink">
                  {step.title}
                </h2>
                <p className="mt-3 text-[0.9375rem] leading-relaxed text-ink-muted">
                  {step.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---- Library showcase ---- */}
      <section className="border-t border-line bg-vellum/40">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <div>
              <p className="eyebrow">
                <span className="text-rubric">§</span> The open library
              </p>
              <h2 className="mt-4 font-serif text-3xl font-medium tracking-tight text-ink sm:text-4xl">
                The canon, free to read.
              </h2>
            </div>
            <Link
              href="/browse"
              className="font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink"
            >
              Browse all books
            </Link>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {featured === undefined &&
              Array.from({ length: 4 }).map((_, i) => (
                <BookCardSkeleton key={i} />
              ))}
            {featured?.recentBooks.slice(0, 4).map((book) => (
              <BookCard key={book._id} book={book} />
            ))}
          </div>
          {featured && featured.recentBooks.length === 0 && (
            <p className="mt-10 text-ink-muted">
              The shelves are being stocked — check back soon, or{" "}
              <Link href="/sign-up" className="underline underline-offset-2">
                create an account
              </Link>{" "}
              to bring your own books.
            </p>
          )}
        </div>
      </section>

      {/* ---- Bring your own books ---- */}
      <section className="border-t border-line">
        <div className="mx-auto max-w-6xl px-6 py-20 lg:grid lg:grid-cols-[11rem_1fr] lg:gap-10">
          <p className="eyebrow lg:pt-2">
            <span className="text-rubric">†</span> Your books
          </p>
          <div className="mt-8 grid gap-12 lg:mt-0 lg:grid-cols-[1.2fr_1fr] lg:gap-16">
            <div>
              <h2 className="font-serif text-3xl font-medium tracking-tight text-ink sm:text-4xl">
                Bring the book you&rsquo;ve been avoiding.
              </h2>
              <p className="mt-5 max-w-lg text-[1.0625rem] leading-relaxed text-ink-muted">
                Upload a book you own in a common format — EPUB, PDF, or plain
                text. Be-ing reads it, finds the terms that would send you to a
                dictionary, and writes a gloss for each one in the context of
                that book. Then it&rsquo;s on your shelf, ready to read.
              </p>
              <p className="mt-4 max-w-lg text-[1.0625rem] leading-relaxed text-ink-muted">
                Built for philosophy — but it works on any book that&rsquo;s
                harder than it should be.
              </p>
              <Link href="/how-it-works" className="btn btn-outline mt-8">
                See how glossing works
              </Link>
            </div>

            {/* Processing vignette — the apparatus at work */}
            <div className="self-center rounded-md border border-line bg-sheet p-6">
              <p className="font-mono text-[0.625rem] uppercase tracking-[0.16em] text-ink-faint">
                Glossing · <span className="italic normal-case">Being and Time</span>
              </p>
              <ul className="mt-5 space-y-3 font-mono text-xs text-ink-muted">
                <li className="flex items-baseline justify-between gap-4">
                  <span>chapters read</span>
                  <span className="text-ink">83 / 83</span>
                </li>
                <li className="flex items-baseline justify-between gap-4">
                  <span>terms found</span>
                  <span className="text-ink">412</span>
                </li>
                <li className="flex items-baseline justify-between gap-4">
                  <span>glosses written</span>
                  <span className="text-rubric">389…</span>
                </li>
              </ul>
              <div className="mt-5 h-px w-full bg-line">
                <div className="h-px w-[94%] bg-rubric" />
              </div>
              <p className="mt-4 text-sm italic leading-relaxed text-ink-muted">
                &ldquo;Dasein&rdquo; — the kind of being that asks what being
                is. Heidegger means you.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ---- Pricing teaser ---- */}
      <section className="border-t border-line bg-vellum/40">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <p className="eyebrow">
            <span className="text-rubric">‡</span> Plans
          </p>
          <div className="mt-8 grid gap-5 md:grid-cols-2">
            <div className="rounded-md border border-line bg-sheet p-8">
              <h2 className="font-serif text-2xl font-medium tracking-tight text-ink">
                Reader
              </h2>
              <p className="mt-1 font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-faint">
                Free, forever
              </p>
              <p className="mt-4 text-[0.9375rem] leading-relaxed text-ink-muted">
                The full public-domain library, completely glossed. Highlights,
                notes, and nothing to pay.
              </p>
              <Link href="/sign-up" className="btn btn-primary mt-6">
                Start reading
              </Link>
            </div>
            <div className="rounded-md border border-line bg-sheet p-8">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="font-serif text-2xl font-medium tracking-tight text-ink">
                  Patron
                </h2>
                <span className="font-mono text-[0.625rem] uppercase tracking-[0.14em] text-rubric">
                  Coming soon
                </span>
              </div>
              <p className="mt-1 font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-faint">
                A small monthly amount
              </p>
              <p className="mt-4 text-[0.9375rem] leading-relaxed text-ink-muted">
                Everything in Reader, plus your own books — upload them and
                read with the full gloss treatment.
              </p>
              <Link href="/pricing" className="btn btn-outline mt-6">
                See pricing
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ---- Closing ---- */}
      <section className="border-t border-line">
        <div className="mx-auto max-w-6xl px-6 py-24 text-center">
          <p className="font-serif text-2xl italic leading-relaxed text-ink-muted">
            &ldquo;All things excellent are as difficult as they are
            rare.&rdquo;
          </p>
          <p className="mt-3 font-mono text-[0.625rem] uppercase tracking-[0.16em] text-ink-faint">
            Spinoza — Ethics, Part V
          </p>
          <h2 className="mx-auto mt-10 max-w-xl font-serif text-4xl font-medium tracking-tight text-ink">
            Difficult, yes. Unreadable, no.
          </h2>
          <div className="mt-8 flex justify-center">
            <Link href="/sign-up" className="btn btn-primary">
              Start reading free
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
