import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-paper px-6 text-center">
      <p className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-ink-faint">
        <span className="text-rubric">¶</span> 404
      </p>
      <h1 className="mt-5 font-serif text-4xl font-medium tracking-tight text-ink sm:text-5xl">
        Not in this edition.
      </h1>
      <p className="mt-4 max-w-md text-lg leading-relaxed text-ink-muted">
        The page you&rsquo;re looking for doesn&rsquo;t exist — but the library
        does.
      </p>
      <div className="mt-9 flex flex-wrap justify-center gap-4">
        <Link href="/browse" className="btn btn-primary">
          Browse the library
        </Link>
        <Link href="/" className="btn btn-outline">
          Back home
        </Link>
      </div>
    </div>
  );
}
