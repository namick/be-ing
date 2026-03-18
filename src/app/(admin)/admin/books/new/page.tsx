"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { api } from "../../../../../../convex/_generated/api";
import Link from "next/link";

const eras = [
  "Ancient",
  "Medieval",
  "Early Modern",
  "Modern",
  "Contemporary",
];

const regions = [
  "Western",
  "Indian",
  "Chinese",
  "Japanese",
  "African",
  "Latin American",
  "Middle Eastern",
  "Indigenous",
];

const schools = [
  "Analytic",
  "Continental",
  "Pragmatist",
  "Existentialist",
  "Scholastic",
  "Stoic",
  "Buddhist",
  "Islamic",
  "Christian",
  "Jewish",
  "Confucian",
  "Daoist",
  "Phenomenological",
];

const TOPIC_OPTIONS = [
  "Metaphysics", "Ontology", "Epistemology", "Ethics", "Logic", "Aesthetics",
  "Political Philosophy", "Philosophy of Mind", "Philosophy of Language",
  "Philosophy of Science", "Philosophy of Religion", "Philosophy of History",
  "Philosophy of Law", "Philosophy of Education", "Philosophy of Mathematics",
  "Social Philosophy", "Moral Psychology", "Philosophical Anthropology",
  "Consciousness Studies", "Free Will", "Personal Identity",
  "Causation", "Time", "Modality", "Truth", "Meaning",
  "Virtue Ethics", "Deontology", "Consequentialism", "Natural Law",
  "Rights Theory", "Justice", "Liberty", "Democracy",
  "Alienation", "Authenticity", "Absurdism", "Nihilism", "Skepticism",
  "Naturalism", "Idealism", "Materialism", "Dualism", "Monism",
  "Pantheism", "Theology", "Mysticism", "Apophatic Theology",
  "Process Philosophy", "Hermeneutics", "Semiotics", "Rhetoric",
  "Phenomenology of Embodiment", "Death and Dying", "Love and Friendship",
  "Happiness", "Suffering", "Beauty", "Sublime",
];

function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export default function NewBookPage() {
  const router = useRouter();
  const createBook = useMutation(api.books.create);

  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [era, setEra] = useState("");
  const [region, setRegion] = useState("");
  const [school, setSchool] = useState("");
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function handleTitleChange(val: string) {
    setTitle(val);
    setSlug(slugify(val));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !author.trim()) {
      setError("Title and author are required.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const bookId = await createBook({
        title: title.trim(),
        author: author.trim(),
        slug: slug || slugify(title),
        description: description.trim() || undefined,
        era: era || undefined,
        region: region || undefined,
        school: school || undefined,
        topics: selectedTopics.length > 0 ? selectedTopics : undefined,
        visibility: "public",
        ownerId: "admin",
        status: "draft",
      });
      router.push(`/admin/books/${bookId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create book");
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6">
        <Link
          href="/admin/books"
          className="text-sm text-stone-500 hover:text-stone-700"
        >
          &larr; Back to Books
        </Link>
      </div>

      <h1 className="text-2xl font-bold tracking-tight text-stone-900">
        Add Book
      </h1>

      <form onSubmit={handleSubmit} className="mt-6 space-y-5">
        {error && (
          <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-stone-700">
            Title
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => handleTitleChange(e.target.value)}
            className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-700">
            Author
          </label>
          <input
            type="text"
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-700">
            Slug
          </label>
          <input
            type="text"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-500 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
            placeholder="auto-generated from title"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-700">
            Description
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-stone-700">
              Era
            </label>
            <select
              value={era}
              onChange={(e) => setEra(e.target.value)}
              className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
            >
              <option value="">Select era...</option>
              {eras.map((e) => (
                <option key={e} value={e}>
                  {e}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-700">
              Region
            </label>
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
            >
              <option value="">Select region...</option>
              {regions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-700">
            School
          </label>
          <select
            value={school}
            onChange={(e) => setSchool(e.target.value)}
            className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
          >
            <option value="">Select school...</option>
            {schools.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-700">
            Topics
          </label>
          <div className="mt-2 flex flex-wrap gap-2">
            {TOPIC_OPTIONS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() =>
                  setSelectedTopics((prev) =>
                    prev.includes(t)
                      ? prev.filter((x) => x !== t)
                      : [...prev, t],
                  )
                }
                className={`rounded-full px-3 py-1 text-sm transition-colors ${
                  selectedTopics.includes(t)
                    ? "bg-stone-800 text-white"
                    : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="flex gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-stone-700 disabled:opacity-50"
          >
            {saving ? "Creating..." : "Create Book"}
          </button>
          <Link
            href="/admin/books"
            className="rounded-md border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-50"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
