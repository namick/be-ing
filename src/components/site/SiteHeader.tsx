"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Show, UserButton } from "@clerk/nextjs";
import { Wordmark } from "./Wordmark";

const NAV_LINKS = [
  { href: "/browse", label: "Library" },
  { href: "/collections", label: "Collections" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/pricing", label: "Pricing" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const [searchInput, setSearchInput] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = searchInput.trim();
    if (trimmed) {
      router.push(`/search?q=${encodeURIComponent(trimmed)}`);
      setSearchInput("");
      setMenuOpen(false);
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/90 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center gap-8 px-6 py-3.5">
        <Wordmark />

        {/* Desktop nav */}
        <nav className="hidden items-center gap-6 md:flex">
          {NAV_LINKS.map((link) => {
            const active = pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`font-mono text-[0.6875rem] uppercase tracking-[0.14em] transition-colors ${
                  active
                    ? "text-ink underline decoration-rubric decoration-2 underline-offset-[6px]"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto hidden items-center gap-5 md:flex">
          <form onSubmit={handleSearchSubmit} className="hidden lg:block">
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search the library…"
              className="w-52 rounded border border-line bg-sheet px-3 py-1.5 font-serif text-sm text-ink placeholder:text-ink-faint focus:border-line-strong focus:outline-none"
            />
          </form>
          <Show when="signed-in">
            <Link
              href="/my-books"
              className="font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-muted transition-colors hover:text-ink"
            >
              My books
            </Link>
            <UserButton />
          </Show>
          <Show when="signed-out">
            <Link
              href="/sign-in"
              className="font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-muted transition-colors hover:text-ink"
            >
              Sign in
            </Link>
            <Link href="/sign-up" className="btn btn-primary !px-4 !py-2">
              Start free
            </Link>
          </Show>
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-expanded={menuOpen}
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          className="ml-auto p-2 text-ink md:hidden"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 18 18"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            {menuOpen ? (
              <path d="M3 3l12 12M15 3L3 15" />
            ) : (
              <path d="M2 4.5h14M2 9h14M2 13.5h14" />
            )}
          </svg>
        </button>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="border-t border-line bg-paper px-6 py-4 md:hidden">
          <form onSubmit={handleSearchSubmit} className="mb-4">
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search the library…"
              className="w-full rounded border border-line bg-sheet px-3 py-2 font-serif text-sm text-ink placeholder:text-ink-faint focus:border-line-strong focus:outline-none"
            />
          </form>
          <nav className="flex flex-col gap-4">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="font-mono text-xs uppercase tracking-[0.14em] text-ink-muted hover:text-ink"
              >
                {link.label}
              </Link>
            ))}
            <Show when="signed-in">
              <Link
                href="/my-books"
                onClick={() => setMenuOpen(false)}
                className="font-mono text-xs uppercase tracking-[0.14em] text-ink-muted hover:text-ink"
              >
                My books
              </Link>
            </Show>
            <Show when="signed-out">
              <Link
                href="/sign-in"
                onClick={() => setMenuOpen(false)}
                className="font-mono text-xs uppercase tracking-[0.14em] text-ink-muted hover:text-ink"
              >
                Sign in
              </Link>
              <Link
                href="/sign-up"
                onClick={() => setMenuOpen(false)}
                className="btn btn-primary self-start"
              >
                Start free
              </Link>
            </Show>
          </nav>
        </div>
      )}
    </header>
  );
}
