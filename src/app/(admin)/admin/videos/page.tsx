"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "../../../../../convex/_generated/api";

export default function AdminVideosPage() {
  const videos = useQuery(api.videos.list);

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

      {videos && videos.length > 0 && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {videos.map((video) => (
            <div
              key={video._id}
              className="rounded-lg border border-stone-200 bg-white p-4"
            >
              <h3 className="font-medium text-stone-900">{video.title}</h3>
              {video.description && (
                <p className="mt-1 line-clamp-2 text-sm text-stone-500">
                  {video.description}
                </p>
              )}
              {video.tags.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {video.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-600"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
              <p className="mt-3 text-xs text-stone-400">
                Uploaded by {video.uploadedBy}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
