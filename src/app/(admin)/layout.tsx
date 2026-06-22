"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const navItems = [
  { href: "/admin/books", label: "Books" },
  { href: "/admin/videos", label: "Videos" },
  { href: "/admin/collections", label: "Collections" },
  { href: "/admin/prompts", label: "Prompts" },
  { href: "/admin/benchmarks", label: "Benchmarks" },
];

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen bg-stone-50">
      {/* Header */}
      <header className="sticky top-0 z-30 flex items-center gap-4 border-b border-stone-200 bg-white px-4 py-3 sm:px-6">
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="rounded p-1 text-stone-500 hover:bg-stone-100 sm:hidden"
          aria-label="Toggle sidebar"
        >
          <svg
            className="h-6 w-6"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            {sidebarOpen ? (
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            ) : (
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 6h16M4 12h16M4 18h16"
              />
            )}
          </svg>
        </button>
        <Link
          href="/"
          className="text-lg font-bold tracking-tight text-stone-900"
        >
          Be-ing
        </Link>
        <span className="rounded bg-stone-800 px-2 py-0.5 text-xs font-medium text-stone-100">
          Admin
        </span>
      </header>

      <div className="flex">
        {/* Sidebar overlay for mobile */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-20 bg-black/30 sm:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Sidebar */}
        <nav
          className={`fixed top-[57px] z-20 h-[calc(100vh-57px)] w-56 border-r border-stone-200 bg-white transition-transform sm:static sm:translate-x-0 ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex flex-col gap-1 p-3">
            {navItems.map((item) => {
              const isActive = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setSidebarOpen(false)}
                  className={`rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-stone-100 text-stone-900"
                      : "text-stone-600 hover:bg-stone-50 hover:text-stone-900"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <div className="mt-4 border-t border-stone-200 pt-4">
              <Link
                href="/"
                onClick={() => setSidebarOpen(false)}
                className="rounded-md px-3 py-2 text-sm font-medium text-stone-500 transition-colors hover:bg-stone-50 hover:text-stone-900"
              >
                &larr; Back to site
              </Link>
            </div>
          </div>
        </nav>

        {/* Main content */}
        <main className="min-h-[calc(100vh-57px)] flex-1 p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
