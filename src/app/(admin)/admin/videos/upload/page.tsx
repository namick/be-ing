"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { api } from "../../../../../../convex/_generated/api";
import Link from "next/link";
import type { Id } from "../../../../../../convex/_generated/dataModel";

export default function UploadVideoPage() {
  const router = useRouter();
  const generateUploadUrl = useMutation(api.videos.generateUploadUrl);
  const createVideo = useMutation(api.videos.create);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [style, setStyle] = useState("");
  const [tags, setTags] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadPhase, setUploadPhase] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      setError("Please select a video file.");
      return;
    }
    if (!title.trim()) {
      setError("Title is required.");
      return;
    }

    setUploading(true);
    setError("");

    try {
      // Step 1: Get upload URL from Convex
      setUploadPhase("Preparing upload...");
      const uploadUrl = await generateUploadUrl();

      // Step 2: Upload the file to Convex storage
      setUploadPhase("Uploading file...");
      const result = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": selectedFile.type },
        body: selectedFile,
      });

      if (!result.ok) {
        throw new Error(`Upload failed: ${result.statusText}`);
      }

      const { storageId } = (await result.json()) as {
        storageId: Id<"_storage">;
      };

      // Step 3: Create the video record in Convex
      setUploadPhase("Saving video record...");
      await createVideo({
        title: title.trim(),
        category: category.trim(),
        style: style.trim(),
        storageId,
        tags: tags
          ? tags
              .split(",")
              .map((t) => t.trim())
              .filter(Boolean)
          : [],
        description: description.trim() || undefined,
        uploadedBy: "admin",
      });

      router.push("/admin/videos");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
      setUploading(false);
      setUploadPhase("");
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6">
        <Link
          href="/admin/videos"
          className="text-sm text-stone-500 hover:text-stone-700"
        >
          &larr; Back to Videos
        </Link>
      </div>

      <h1 className="text-2xl font-bold tracking-tight text-stone-900">
        Upload Video
      </h1>

      <form onSubmit={handleSubmit} className="mt-6 space-y-5">
        {error && (
          <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-stone-700">
            Video File (mp4)
          </label>
          <div className="mt-1">
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4"
              onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
              className="block w-full text-sm text-stone-500 file:mr-4 file:rounded-md file:border file:border-stone-300 file:bg-white file:px-4 file:py-2 file:text-sm file:font-medium file:text-stone-700 hover:file:bg-stone-50"
            />
          </div>
          {selectedFile && (
            <p className="mt-1 text-xs text-stone-500">
              {selectedFile.name} ({(selectedFile.size / 1024 / 1024).toFixed(1)}{" "}
              MB)
            </p>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-700">
            Title
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-700">
            Category
          </label>
          <input
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
            placeholder="e.g. nature, abstract, urban"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-700">
            Style
          </label>
          <input
            type="text"
            value={style}
            onChange={(e) => setStyle(e.target.value)}
            className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
            placeholder="e.g. slow-motion, timelapse, aerial"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-700">
            Description
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-700">
            Tags (comma-separated)
          </label>
          <input
            type="text"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
            placeholder="nature, ambient, philosophy"
          />
        </div>

        <div className="flex gap-3 pt-2">
          <button
            type="submit"
            disabled={uploading}
            className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-stone-700 disabled:opacity-50"
          >
            {uploading ? uploadPhase || "Uploading..." : "Upload Video"}
          </button>
          <Link
            href="/admin/videos"
            className="rounded-md border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-50"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
