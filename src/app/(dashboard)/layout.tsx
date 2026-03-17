"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserButton } from "@clerk/nextjs";

const navLinks = [
  { href: "/my-books", label: "My Books" },
  { href: "/browse", label: "Browse Library" },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-stone-50">
      {/* Mobile top nav */}
      <header className="border-b border-stone-200 bg-white md:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <Link
            href="/"
            className="font-serif text-lg font-bold tracking-tight text-stone-900"
          >
            Be-ing
          </Link>
          <UserButton />
        </div>
        <nav className="flex gap-1 px-4 pb-3">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                pathname.startsWith(link.href)
                  ? "bg-stone-200 font-medium text-stone-900"
                  : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </header>

      <div className="md:flex">
        {/* Desktop sidebar */}
        <aside className="hidden w-56 shrink-0 border-r border-stone-200 bg-white md:block">
          <div className="sticky top-0 flex h-screen flex-col">
            <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
              <Link
                href="/"
                className="font-serif text-lg font-bold tracking-tight text-stone-900"
              >
                Be-ing
              </Link>
              <UserButton />
            </div>
            <div className="px-3 pt-4">
              <p className="px-2 pb-2 text-xs font-medium uppercase tracking-wider text-stone-400">
                My Library
              </p>
              <nav className="flex flex-col gap-0.5">
                {navLinks.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`rounded-md px-3 py-2 text-sm transition-colors ${
                      pathname.startsWith(link.href)
                        ? "bg-stone-100 font-medium text-stone-900"
                        : "text-stone-600 hover:bg-stone-50 hover:text-stone-900"
                    }`}
                  >
                    {link.label}
                  </Link>
                ))}
              </nav>
              <div className="mt-4 border-t border-stone-200 pt-4">
                <Link
                  href="/"
                  className="rounded-md px-3 py-2 text-sm text-stone-500 transition-colors hover:bg-stone-50 hover:text-stone-900"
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
