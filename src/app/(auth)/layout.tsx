import Link from "next/link";
import { Wordmark } from "@/components/site/Wordmark";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-paper px-6 py-12">
      <div className="flex flex-col items-center text-center">
        <Wordmark className="text-2xl" />
        <p className="mt-3 font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-ink-muted">
          A reading room for difficult books
        </p>
      </div>

      <div className="mt-10 flex justify-center">{children}</div>

      <p className="mt-10 text-center">
        <Link
          href="/"
          className="font-mono text-[0.625rem] uppercase tracking-[0.14em] text-ink-faint transition-colors hover:text-ink"
        >
          &larr; Back to the reading room
        </Link>
      </p>
    </div>
  );
}
