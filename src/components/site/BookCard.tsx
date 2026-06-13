import Link from "next/link";

export type BookCardBook = {
  slug: string;
  title: string;
  author: string;
  era?: string;
  region?: string;
  school?: string;
};

/**
 * Typographic "cover" card — a rubric rule, the era as apparatus label,
 * the title doing the work. Used everywhere a book is listed.
 */
export function BookCard({ book }: { book: BookCardBook }) {
  return (
    <Link
      href={`/${book.slug}`}
      className="group flex min-h-52 flex-col rounded-md border border-line bg-sheet p-6 transition-all duration-150 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[0_2px_12px_rgba(32,34,43,0.06)]"
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="h-0.5 w-8 shrink-0 self-center bg-rubric transition-all duration-200 group-hover:w-12" />
        {book.era && (
          <span className="font-mono text-[0.625rem] uppercase tracking-[0.14em] text-ink-faint">
            {book.era}
          </span>
        )}
      </div>
      <h3 className="mt-5 font-serif text-xl font-medium leading-snug tracking-tight text-ink">
        {book.title}
      </h3>
      <p className="mt-2 text-[0.6875rem] uppercase tracking-[0.14em] text-ink-muted">
        {book.author}
      </p>
      <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-5">
        {[book.school, book.region]
          .filter((v): v is string => Boolean(v))
          .map((label) => (
            <span
              key={label}
              className="font-mono text-[0.625rem] uppercase tracking-[0.12em] text-ink-faint"
            >
              {label}
            </span>
          ))}
      </div>
    </Link>
  );
}

export function BookCardSkeleton() {
  return (
    <div className="min-h-52 animate-pulse rounded-md border border-line bg-sheet p-6">
      <div className="h-0.5 w-8 bg-line" />
      <div className="mt-5 h-6 w-3/4 rounded bg-line" />
      <div className="mt-3 h-3 w-1/2 rounded bg-vellum" />
      <div className="mt-10 h-3 w-1/3 rounded bg-vellum" />
    </div>
  );
}
