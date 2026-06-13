import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "About",
  description:
    "Why Be-ing exists: hard books should be readable, and the real wall is vocabulary. A note on the practice, and on the name.",
};

export default function AboutPage() {
  return (
    <section className="mx-auto max-w-6xl px-6 pb-24 pt-16 sm:pt-24">
      <div className="max-w-2xl">
        <p className="eyebrow">
          <span className="text-rubric">⁂</span> About
        </p>
        <h1 className="mt-5 font-serif text-4xl font-medium leading-[1.05] tracking-tight text-ink sm:text-5xl">
          Hard books should be readable.
        </h1>

        <div className="mt-10 space-y-6 text-[1.0625rem] leading-[1.8] text-ink">
          <p>
            There is a gap between wanting to read philosophy and being able
            to. Plenty of people own the <em>Ethics</em> or{" "}
            <em>Being and Time</em>; far fewer have read past the opening
            pages. The usual conclusion — that these books are for someone
            else, someone trained — is wrong.
          </p>
          <p>
            The real wall is vocabulary. Philosophers build arguments out of
            ordinary words bent to technical purposes: <em>substance</em>,{" "}
            <em>mode</em>, <em>a priori</em>, <em>Dasein</em>. Reach for a
            dictionary and you get the ordinary meaning, which is precisely
            the one the author has set aside. Misread a dozen of those words
            and the book stops making sense — not because the thinking is
            beyond you, but because you are reading a different book than the
            one that was written.
          </p>
          <p>
            Readers have always known this, and they have always built tools:
            companion volumes, lexicons, study guides, margins crowded with
            pencil. Medieval scribes glossed their manuscripts between the
            lines. The practice is ancient. The trouble is that it has always
            lived outside the page — in a second book, a second window, a
            second place to lose.
          </p>
          <p>
            Be-ing builds the practice into the page. Every load-bearing term
            carries a gloss written for the book it sits in, one tap away in
            the margin. You stay in the text, the apparatus comes to you, and
            the hard book turns back into a book.
          </p>
          <p>
            The name comes from the translators. When Heidegger wrote{" "}
            <em>Seyn</em> — being, spelled strangely on purpose — his English
            translators reached for a hyphen: <em>be-ing</em>, a word made
            strange so you would look at it again. That is the whole method,
            and the whole hope: slow the word down until you can finally see
            it.
          </p>
        </div>

        <div className="section-divider" aria-hidden="true" />

        <div className="flex flex-wrap items-center gap-4">
          <Link href="/sign-up" className="btn btn-primary">
            Start reading free
          </Link>
          <Link href="/browse" className="btn btn-outline">
            Browse the library
          </Link>
        </div>
      </div>
    </section>
  );
}
