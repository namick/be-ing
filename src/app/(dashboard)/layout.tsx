"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserButton } from "@clerk/nextjs";
import { Wordmark } from "@/components/site/Wordmark";

const navLinks = [
  { href: "/my-books", label: "My books" },
  { href: "/browse", label: "Browse library" },
  { href: "/account", label: "Account" },
];

function navItemClass(active: boolean) {
  return `font-mono text-[0.6875rem] uppercase tracking-[0.14em] transition-colors ${
    active
      ? "text-ink underline decoration-rubric decoration-2 underline-offset-[6px]"
      : "text-ink-muted hover:text-ink"
  }`;
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-paper">
      {/* Mobile top nav */}
      <header className="border-b border-line bg-sheet md:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <Wordmark />
          <UserButton />
        </div>
        <nav className="flex flex-wrap gap-x-5 gap-y-1 px-4 pb-3">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`py-1.5 ${navItemClass(pathname.startsWith(link.href))}`}
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </header>

      <div className="md:flex">
        {/* Desktop sidebar */}
        <aside className="hidden w-56 shrink-0 border-r border-line bg-sheet md:block">
          <div className="sticky top-0 flex h-screen flex-col">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <Wordmark />
              <UserButton />
            </div>
            <div className="px-5 pt-6">
              <p className="font-mono text-[0.625rem] uppercase tracking-[0.16em] text-ink-faint">
                Your library
              </p>
              <nav className="mt-4 flex flex-col items-start gap-3">
                {navLinks.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`py-1 ${navItemClass(pathname.startsWith(link.href))}`}
                  >
                    {link.label}
                  </Link>
                ))}
              </nav>
              <div className="mt-6 border-t border-line pt-5">
                <Link
                  href="/"
                  className="font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-faint transition-colors hover:text-ink"
                >
                  &larr; Home
                </Link>
              </div>
            </div>
          </div>
        </aside>

        {/* Main content */}
        <main className="flex-1 px-4 py-8 md:px-8 lg:px-12">
          <div className="mx-auto max-w-4xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
