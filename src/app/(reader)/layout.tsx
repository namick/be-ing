"use client";

import Link from "next/link";

export default function ReaderLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Link
        href="/browse"
        className="fixed left-4 top-4 z-50 rounded border border-line bg-paper/90 px-3 py-1.5 font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-muted opacity-0 backdrop-blur-sm transition hover:border-line-strong hover:text-ink hover:opacity-100 focus:opacity-100 sm:opacity-60"
        aria-label="Back to library"
      >
        &larr; Library
      </Link>
      {children}
    </>
  );
}
