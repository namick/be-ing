"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { useParams } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { api } from "../../../../convex/_generated/api";

export default function BookPage() {
  const params = useParams<{ bookSlug: string }>();
  const bookSlug = params.bookSlug;
  const { userId } = useAuth();

  const book = useQuery(api.books.getBySlug, { slug: bookSlug });
  const chapters = useQuery(
    api.chapters.listByBook,
    book ? { bookId: book._id } : "skip",
  );

  const isOwner = book && userId && book.ownerId === userId;

  if (book === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50">
        <p className="text-stone-500">Loading...</p>
      </div>
    );
  }

  if (book === null) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-stone-50">
        <h1 className="text-2xl font-bold text-stone-900">Book not found</h1>
        <Link
          href="/browse"
          className="mt-4 text-sm text-stone-500 underline hover:text-stone-700"
        >
          Back to library
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50">
      <div className="mx-auto max-w-2xl px-6 py-16">
        <div className="flex items-center gap-4">
          <Link
            href="/browse"
            className="text-sm text-stone-400 hover:text-stone-600"
          >
            &larr; Library
          </Link>
          {isOwner && (
            <Link
              href={`/my-books/${book._id}`}
              className="rounded bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-600 transition-colors hover:bg-stone-200 hover:text-stone-900"
            >
              Manage
            </Link>
          )}
        </div>

        <h1 className="mt-8 font-serif text-4xl font-bold tracking-tight text-stone-900">
          {book.title}
        </h1>
        <p className="mt-2 text-lg text-stone-600">{book.author}</p>

        {book.description && (
          <p className="mt-6 leading-relaxed text-stone-700">
            {book.description}
          </p>
        )}

        <div className="mt-12">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-stone-400">
            Chapters
          </h2>

          {chapters === undefined ? (
            <p className="mt-4 text-stone-500">Loading chapters...</p>
          ) : chapters.length === 0 ? (
            <p className="mt-4 text-stone-500">No chapters yet</p>
          ) : (
            <ol className="mt-4 space-y-3">
              {chapters.map((chapter, index) => (
                <li key={chapter._id}>
                  <Link
                    href={`/${bookSlug}/${chapter.slug}`}
                    className="group flex items-baseline gap-3"
                  >
                    <span className="text-sm text-stone-400">
                      {index + 1}
                    </span>
                    <span className="font-serif text-lg text-stone-800 group-hover:text-stone-600">
                      {chapter.title}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
