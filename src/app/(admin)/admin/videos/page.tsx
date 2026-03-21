"use client";

import Link from "next/link";
import { useState, useRef, useCallback, useEffect } from "react";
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
  promptId?: Id<"videoPrompts">;
  disabled?: boolean;
};

type PromptGroup = {
  promptId: string | undefined;
  promptText: string | undefined;
  videos: Video[];
};

type StyleGroup = {
  style: string;
  prompts: PromptGroup[];
  totalVideos: number;
};

type CategoryGroup = {
  category: string;
  label: string;
  styles: StyleGroup[];
  totalVideos: number;
};

function groupByCategory(videos: Video[]): CategoryGroup[] {
  const categoryMap = new Map<
    string,
    Map<string, Map<string, { promptText: string | undefined; videos: Video[] }>>
  >();

  for (const video of videos) {
    const cat = video.category || "uncategorized";
    const sty = video.style || "unknown";
    const promptKey = video.promptId ?? "no-prompt";

    if (!categoryMap.has(cat)) categoryMap.set(cat, new Map());
    const styleMap = categoryMap.get(cat)!;

    if (!styleMap.has(sty)) styleMap.set(sty, new Map());
    const promptMap = styleMap.get(sty)!;

    if (!promptMap.has(promptKey)) {
      promptMap.set(promptKey, {
        promptText: video.description,
        videos: [],
      });
    }
    promptMap.get(promptKey)!.videos.push(video);
  }

  const sorted = Array.from(categoryMap.entries()).sort(([a], [b]) =>
    a.localeCompare(b),
  );

  return sorted.map(([category, styleMap]) => {
    const styles = Array.from(styleMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([style, promptMap]) => {
        const prompts: PromptGroup[] = Array.from(promptMap.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([promptId, { promptText, videos }]) => ({
            promptId: promptId === "no-prompt" ? undefined : promptId,
            promptText,
            videos,
          }));
        const totalVideos = prompts.reduce(
          (sum, p) => sum + p.videos.length,
          0,
        );
        return { style, prompts, totalVideos };
      });
    const totalVideos = styles.reduce((sum, s) => sum + s.totalVideos, 0);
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
  onToggleDisabled,
  onPlay,
}: {
  video: Video;
  onDelete: (id: Id<"videos">) => void;
  onToggleDisabled: (id: Id<"videos">) => void;
  onPlay: (video: Video) => void;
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

  function handleToggle() {
    onToggleDisabled(video._id);
  }

  return (
    <div
      className={`group relative overflow-hidden rounded-lg border border-stone-200 bg-white ${video.disabled ? "opacity-40" : ""}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <div
        className="relative aspect-[9/16] cursor-pointer bg-stone-900"
        onClick={() => onPlay(video)}
      >
        <video
          ref={videoRef}
          src={video.url}
          muted
          loop
          playsInline
          preload="metadata"
          className="h-full w-full object-cover"
        />
        <div className="absolute right-1.5 top-1.5 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
          <button
            onClick={handleToggle}
            className="rounded bg-black/60 p-1 text-white/80 transition-colors hover:bg-stone-600 hover:text-white"
            title={video.disabled ? "Enable video" : "Disable video"}
          >
            {video.disabled ? (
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
                  d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.878 9.878L3 3m6.878 6.879L21 21"
                />
              </svg>
            ) : (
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
                  d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                />
              </svg>
            )}
          </button>
          <button
            onClick={handleDelete}
            disabled={deleting}
            className="rounded bg-black/60 p-1 text-white/80 transition-colors hover:bg-red-600 hover:text-white disabled:opacity-50"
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
  onToggleDisabled,
  onPlayVideo,
}: {
  group: StyleGroup;
  onDeleteVideo: (id: Id<"videos">) => void;
  onToggleDisabled: (id: Id<"videos">) => void;
  onPlayVideo: (video: Video) => void;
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
            {group.totalVideos} video{group.totalVideos !== 1 ? "s" : ""}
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
          {group.prompts.map((promptGroup, idx) => (
            <div
              key={promptGroup.promptId ?? `no-prompt-${idx}`}
              className={idx > 0 ? "mt-4" : ""}
            >
              {promptGroup.promptText && (
                <p className="mb-3 text-sm italic text-stone-500">
                  {promptGroup.promptText}
                </p>
              )}
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                {promptGroup.videos.map((video) => (
                  <VideoCard
                    key={video._id}
                    video={video}
                    onDelete={onDeleteVideo}
                    onToggleDisabled={onToggleDisabled}
                    onPlay={onPlayVideo}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CategorySection({
  group,
  onDeleteVideo,
  onToggleDisabled,
  onPlayVideo,
}: {
  group: CategoryGroup;
  onDeleteVideo: (id: Id<"videos">) => void;
  onToggleDisabled: (id: Id<"videos">) => void;
  onPlayVideo: (video: Video) => void;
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
              onToggleDisabled={onToggleDisabled}
              onPlayVideo={onPlayVideo}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function VideoLightbox({
  video,
  onClose,
}: {
  video: Video;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    videoRef.current?.play();
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] max-w-[90vw]"
        onClick={(e) => e.stopPropagation()}
      >
        <video
          ref={videoRef}
          src={video.url}
          controls
          autoPlay
          loop
          playsInline
          className="max-h-[90vh] max-w-[90vw] rounded-lg"
        />
        <button
          onClick={onClose}
          className="absolute -right-3 -top-3 rounded-full bg-stone-800 p-1.5 text-white shadow-lg transition-colors hover:bg-stone-700"
        >
          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
        <p className="mt-2 text-center text-sm text-stone-400">{video.title}</p>
      </div>
    </div>
  );
}

export default function AdminVideosPage() {
  const videos = useQuery(api.videos.list);
  const removeVideo = useMutation(api.videos.remove);
  const toggleDisabled = useMutation(api.videos.toggleDisabled);
  const [lightboxVideo, setLightboxVideo] = useState<Video | null>(null);

  const groups = videos ? groupByCategory(videos as Video[]) : null;
  const totalVideos = videos?.length ?? 0;
  const totalStyles =
    groups?.reduce((sum, g) => sum + g.styles.length, 0) ?? 0;

  function handleDelete(videoId: Id<"videos">) {
    removeVideo({ videoId });
  }

  function handleToggleDisabled(videoId: Id<"videos">) {
    toggleDisabled({ videoId });
  }

  return (
    <div className="mx-auto max-w-4xl">
      {lightboxVideo && (
        <VideoLightbox
          video={lightboxVideo}
          onClose={() => setLightboxVideo(null)}
        />
      )}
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
                onToggleDisabled={handleToggleDisabled}
                onPlayVideo={setLightboxVideo}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
