import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-stone-50">
      <h1 className="font-serif text-5xl font-light tracking-tight text-stone-900">
        404
      </h1>
      <p className="mt-4 text-lg text-stone-500">Page not found</p>
      <Link
        href="/"
        className="mt-8 border border-stone-300 px-6 py-2.5 text-sm tracking-wide text-stone-700 transition-colors hover:border-stone-500 hover:text-stone-900"
      >
        Back to Home
      </Link>
    </div>
  );
}
