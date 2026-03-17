"use client";

import { useQuery } from "convex/react";
import { useAuth } from "@clerk/nextjs";
import { api } from "../../../../../convex/_generated/api";
import { ReadingPane } from "@/components/reader/ReadingPane";
import { useParams, useRouter } from "next/navigation";

export default function ChapterPage() {
  const params = useParams<{ bookSlug: string; chapterSlug: string }>();
  const router = useRouter();
  const { isSignedIn } = useAuth();

  const data = useQuery(api.reading.getChapterReading, {
    bookSlug: params.bookSlug,
    chapterSlug: params.chapterSlug,
  });

  // Loading state
  if (data === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50">
        <div className="text-center">
          <div className="animate-pulse text-stone-400 text-lg font-serif italic">
            Loading...
          </div>
        </div>
      </div>
    );
  }

  // Not found state
  if (data === null) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-stone-50">
        <h1 className="text-2xl font-bold text-stone-700 mb-2">Not Found</h1>
        <p className="text-stone-500">
          The book or chapter you are looking for does not exist.
        </p>
      </div>
    );
  }

  const handleChapterSelect = (chapterKey: string) => {
    router.push(`/${params.bookSlug}/${chapterKey}`);
  };

  return (
    <ReadingPane
      sections={data.sections}
      content={data.content}
      videoMap={data.videoMap}
      chapters={data.chapters}
      currentChapter={data.currentChapter}
      onChapterSelect={handleChapterSelect}
      sectionIds={data.sectionIds}
      isAuthenticated={isSignedIn ?? false}
    />
  );
}
