"use client";

import Link from "next/link";
import { useState, useRef, useCallback } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";

const CATEGORY_LABELS: Record<string, string> = {
  metaphysics: "Metaphysics & Being",
  epistemology: "Epistemology & Knowledge",
  ethics: "Ethics & Moral Philosophy",
  existentialism: "Existentialism & Phenomenology",
  ancient: "Ancient Philosophy",
  eastern: "Eastern Philosophy",
  political: "Political Philosophy & Justice",
  mind: "Philosophy of Mind & Consciousness",
  aesthetics: "Aesthetics & Philosophy of Art",
  language: "Philosophy of Language & Logic",
  time: "Philosophy of Time",
  nature: "Philosophy of Nature & Science",
};

function formatStyle(style: string) {
  return style
    .replace(/^\d+-/, "")
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

type Video = {
  _id: Id<"videos">;
  title: string;
  style: string;
  category: string;
  url: string;
  tags: string[];
  description?: string;
  uploadedBy: string;
};

type StyleGroup = {
  style: string;
  videos: Video[];
};

type CategoryGroup = {
  category: string;
  label: string;
  styles: StyleGroup[];
  totalVideos: number;
};

function groupByCategory(videos: Video[]): CategoryGroup[] {
  const categoryMap = new Map<string, Map<string, Video[]>>();

  for (const video of videos) {
    const cat = video.category || "uncategorized";
    const sty = video.style || "unknown";
    if (!categoryMap.has(cat)) categoryMap.set(cat, new Map());
    const styleMap = categoryMap.get(cat)!;
    if (!styleMap.has(sty)) styleMap.set(sty, []);
    styleMap.get(sty)!.push(video);
  }

  const sorted = Array.from(categoryMap.entries()).sort(([a], [b]) =>
    a.localeCompare(b),
  );

  return sorted.map(([category, styleMap]) => {
    const styles = Array.from(styleMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([style, videos]) => ({ style, videos }));
    const totalVideos = styles.reduce((sum, s) => sum + s.videos.length, 0);
    return {
      category,
      label: CATEGORY_LABELS[category] || category,
      styles,
      totalVideos,
    };
  });
}

function VideoCard({
  video,
  onDelete,
}: {
  video: Video;
  onDelete: (id: Id<"videos">) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [deleting, setDeleting] = useState(false);

  const handleMouseEnter = useCallback(() => {
    videoRef.current?.play();
  }, []);

  const handleMouseLeave = useCallback(() => {
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.currentTime = 0;
    }
  }, []);

  function handleDelete() {
    if (!confirm(`Delete "${video.title}"?`)) return;
    setDeleting(true);
    onDelete(video._id);
  }

  return (
    <div
      className="group relative overflow-hidden rounded-lg border border-stone-200 bg-white"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <div className="relative aspect-[9/16] bg-stone-900">
        <video
          ref={videoRef}
          src={video.url}
          muted
          loop
          playsInline
          preload="metadata"
          className="h-full w-full object-cover"
        />
        <button
          onClick={handleDelete}
          disabled={deleting}
          className="absolute right-1.5 top-1.5 rounded bg-black/60 p-1 text-white/80 opacity-0 transition-opacity hover:bg-red-600 hover:text-white group-hover:opacity-100 disabled:opacity-50"
          title="Delete video"
        >
          <svg
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
            />
          </svg>
        </button>
      </div>
      <div className="px-2.5 py-2">
        <p className="truncate text-xs font-medium text-stone-700">
          {video.title}
        </p>
      </div>
    </div>
  );
}

function StyleSection({
  group,
  onDeleteVideo,
}: {
  group: StyleGroup;
  onDeleteVideo: (id: Id<"videos">) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="border-t border-stone-100 first:border-t-0">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm transition-colors hover:bg-stone-50"
      >
        <span className="font-medium text-stone-700">
          {formatStyle(group.style)}
        </span>
        <span className="flex items-center gap-2">
          <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-500">
            {group.videos.length} video{group.videos.length !== 1 ? "s" : ""}
          </span>
          <svg
            className={`h-4 w-4 text-stone-400 transition-transform ${expanded ? "rotate-180" : ""}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M19 9l-7 7-7-7"
            />
          </svg>
        </span>
      </button>

      {expanded && (
        <div className="border-t border-stone-100 bg-stone-50/50 px-4 py-3">
          {group.videos[0]?.description && (
            <p className="mb-3 text-sm italic text-stone-500">
              {group.videos[0].description}
            </p>
          )}
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {group.videos.map((video) => (
              <VideoCard
                key={video._id}
                video={video}
                onDelete={onDeleteVideo}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function CategorySection({
  group,
  onDeleteVideo,
}: {
  group: CategoryGroup;
  onDeleteVideo: (id: Id<"videos">) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="overflow-hidden rounded-lg border border-stone-200 bg-white">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center justify-between px-5 py-4 text-left transition-colors hover:bg-stone-50"
      >
        <div>
          <h2 className="font-semibold text-stone-900">{group.label}</h2>
          <p className="mt-0.5 text-xs text-stone-500">
            {group.styles.length} style{group.styles.length !== 1 ? "s" : ""}
            {" · "}
            {group.totalVideos} video{group.totalVideos !== 1 ? "s" : ""}
          </p>
        </div>
        <svg
          className={`h-5 w-5 text-stone-400 transition-transform ${expanded ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </button>

      {expanded && (
        <div className="border-t border-stone-200">
          {group.styles.map((styleGroup) => (
            <StyleSection
              key={styleGroup.style}
              group={styleGroup}
              onDeleteVideo={onDeleteVideo}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function AdminVideosPage() {
  const videos = useQuery(api.videos.list);
  const removeVideo = useMutation(api.videos.remove);

  const groups = videos ? groupByCategory(videos as Video[]) : null;
  const totalVideos = videos?.length ?? 0;
  const totalStyles =
    groups?.reduce((sum, g) => sum + g.styles.length, 0) ?? 0;

  function handleDelete(videoId: Id<"videos">) {
    removeVideo({ videoId });
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight text-stone-900">
          Videos
        </h1>
        <Link
          href="/admin/videos/upload"
          className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-stone-700"
        >
          Upload Video
        </Link>
      </div>

      {videos === undefined && (
        <p className="mt-8 text-sm text-stone-500">Loading...</p>
      )}

      {videos && videos.length === 0 && (
        <p className="mt-8 text-sm text-stone-500">
          No videos yet. Upload your first one.
        </p>
      )}

      {groups && groups.length > 0 && (
        <>
          <div className="mt-4 flex gap-4 text-sm text-stone-500">
            <span>{totalVideos} videos</span>
            <span>{groups.length} categories</span>
            <span>{totalStyles} styles</span>
          </div>

          <div className="mt-6 space-y-3">
            {groups.map((group) => (
              <CategorySection
                key={group.category}
                group={group}
                onDeleteVideo={handleDelete}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
