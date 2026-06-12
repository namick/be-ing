"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useMutation } from "convex/react";
import { api } from "../../../../../convex/_generated/api";

const backLinkClass =
  "font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-muted transition-colors hover:text-ink";
const labelClass =
  "block font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-muted";
const inputClass =
  "mt-2 block w-full rounded border border-line bg-sheet px-3 py-2 font-serif text-[0.9375rem] text-ink placeholder:text-ink-faint focus:border-line-strong focus:outline-none";

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export default function NewBookPage() {
  const router = useRouter();
  const createBook = useMutation(api.userBooks.createMyBook);

  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const slug = slugify(title);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!title.trim() || !author.trim()) {
      setError("Title and author are required.");
      return;
    }

    setSubmitting(true);
    try {
      const bookId = await createBook({
        title: title.trim(),
        author: author.trim(),
        slug,
        description: description.trim() || undefined,
      });
      router.push(`/my-books/${bookId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create book.");
      setSubmitting(false);
    }
  }

  return (
    <div>
      <Link href="/my-books" className={backLinkClass}>
        &larr; Back to my books
      </Link>

      <p className="eyebrow mt-6">
        <span className="text-rubric">†</span> Your shelf
      </p>
      <h1 className="mt-3 font-serif text-3xl font-medium tracking-tight text-ink">
        Add a book
      </h1>

      <form onSubmit={handleSubmit} className="mt-8 max-w-lg space-y-6">
        <div>
          <label htmlFor="title" className={labelClass}>
            Title
          </label>
          <input
            id="title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={inputClass}
            placeholder="The Republic"
          />
          {slug && (
            <p className="mt-2 font-mono text-[0.625rem] tracking-[0.08em] text-ink-faint">
              slug: {slug}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="author" className={labelClass}>
            Author
          </label>
          <input
            id="author"
            type="text"
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            className={inputClass}
            placeholder="Plato"
          />
        </div>

        <div>
          <label htmlFor="description" className={labelClass}>
            Description <span className="text-ink-faint">(optional)</span>
          </label>
          <textarea
            id="description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className={inputClass}
            placeholder="A brief description of the book&hellip;"
          />
        </div>

        {error && <p className="text-sm text-rubric">{error}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="btn btn-primary disabled:cursor-default disabled:opacity-50"
        >
          {submitting ? "Creating…" : "Create book"}
        </button>
      </form>
    </div>
  );
}
