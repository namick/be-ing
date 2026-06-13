import Link from "next/link";
import { Wordmark } from "./Wordmark";

const COLUMNS = [
  {
    heading: "Library",
    links: [
      { href: "/browse", label: "Browse books" },
      { href: "/collections", label: "Collections" },
      { href: "/search", label: "Search" },
    ],
  },
  {
    heading: "Product",
    links: [
      { href: "/how-it-works", label: "How it works" },
      { href: "/pricing", label: "Pricing" },
      { href: "/my-books", label: "Your books" },
    ],
  },
  {
    heading: "Be-ing",
    links: [
      { href: "/about", label: "About" },
      { href: "/sign-in", label: "Sign in" },
      { href: "/sign-up", label: "Create account" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="bg-night text-paper">
      <div className="mx-auto max-w-6xl px-6 py-16">
        <div className="grid gap-12 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
          <div>
            <Wordmark dark />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-paper/60">
              A reading room for difficult books. Every technical term, glossed
              where you read it.
            </p>
          </div>
          {COLUMNS.map((col) => (
            <div key={col.heading}>
              <h3 className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-paper/40">
                {col.heading}
              </h3>
              <ul className="mt-4 space-y-3">
                {col.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="text-sm text-paper/75 transition-colors hover:text-paper"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-16 flex flex-col gap-3 border-t border-paper/10 pt-8 sm:flex-row sm:items-baseline sm:justify-between">
          <p className="font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-paper/40">
            © {new Date().getFullYear()} Be-ing
          </p>
          <p className="text-sm italic text-paper/40">
            <span className="not-italic text-rubric-bright">⁂</span>&ensp;Set in
            Literata &amp; Geist Mono. Library texts from the public domain.
          </p>
        </div>
      </div>
    </footer>
  );
}
