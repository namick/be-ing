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
        className="fixed left-4 top-4 z-50 rounded-full bg-stone-900/60 px-3 py-1.5 text-xs text-stone-200 opacity-0 backdrop-blur-sm transition-opacity hover:bg-stone-900/80 hover:opacity-100 focus:opacity-100 sm:opacity-30"
        aria-label="Back to library"
      >
        &larr; Library
      </Link>
      {children}
    </>
  );
}
