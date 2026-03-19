"use client";

import { useState } from "react";
import { DefinitionReview } from "./DefinitionReview";

interface DefinitionData {
  _id: string;
  term: string;
  slug: string;
  description: string;
  type: string;
}

interface OccurrenceData {
  _id: string;
  inContext: string;
  anchorId: string;
  definition: DefinitionData;
}

export interface SectionData {
  _id: string;
  sectionKey: string;
  title?: string;
  description?: string;
  markdownContent: string;
  order: number;
  definitionOccurrences: OccurrenceData[];
}

interface SectionReviewProps {
  section: SectionData;
  onUpdateSection: (
    sectionId: string,
    fields: {
      title?: string;
      description?: string;
      markdownContent?: string;
      sectionKey?: string;
    },
  ) => void;
  onRemoveSection: (sectionId: string) => void;
  onUpdateOccurrence: (occurrenceId: string, inContext: string) => void;
  onUpdateDefinition: (
    definitionId: string,
    fields: { term?: string; description?: string },
  ) => void;
  onRemoveOccurrence: (occurrenceId: string) => void;
}

export function SectionReview({
  section,
  onUpdateSection,
  onRemoveSection,
  onUpdateOccurrence,
  onUpdateDefinition,
  onRemoveOccurrence,
}: SectionReviewProps) {
  const [editingTitle, setEditingTitle] = useState(false);
  const [editingDescription, setEditingDescription] = useState(false);
  const [contentExpanded, setContentExpanded] = useState(false);
  const [editingContent, setEditingContent] = useState(false);
  const [confirmingRemove, setConfirmingRemove] = useState(false);

  const [titleValue, setTitleValue] = useState(section.title ?? "");
  const [descriptionValue, setDescriptionValue] = useState(
    section.description ?? "",
  );
  const [contentValue, setContentValue] = useState(section.markdownContent);

  function handleSaveTitle() {
    onUpdateSection(section._id, { title: titleValue });
    setEditingTitle(false);
  }

  function handleSaveDescription() {
    onUpdateSection(section._id, { description: descriptionValue });
    setEditingDescription(false);
  }

  function handleSaveContent() {
    onUpdateSection(section._id, { markdownContent: contentValue });
    setEditingContent(false);
  }

  function handleRemove() {
    if (confirmingRemove) {
      onRemoveSection(section._id);
      setConfirmingRemove(false);
    } else {
      setConfirmingRemove(true);
    }
  }

  return (
    <div className="rounded-lg border border-stone-200 bg-white p-5">
      {/* Section header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {/* Title */}
          {editingTitle ? (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={titleValue}
                onChange={(e) => setTitleValue(e.target.value)}
                className="block w-full rounded border border-stone-300 bg-white px-2 py-1 text-sm font-medium text-stone-900 focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
              />
              <button
                onClick={handleSaveTitle}
                className="shrink-0 rounded bg-stone-800 px-2.5 py-1 text-xs font-medium text-white hover:bg-stone-700"
              >
                Save
              </button>
              <button
                onClick={() => {
                  setTitleValue(section.title ?? "");
                  setEditingTitle(false);
                }}
                className="shrink-0 rounded border border-stone-300 px-2.5 py-1 text-xs font-medium text-stone-600 hover:bg-stone-100"
              >
                Cancel
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-stone-900">
                {section.title || "(untitled)"}
              </h3>
              <button
                onClick={() => setEditingTitle(true)}
                className="text-xs text-stone-400 hover:text-stone-700"
              >
                Edit
              </button>
            </div>
          )}

          {/* Description */}
          <div className="mt-1">
            {editingDescription ? (
              <div className="space-y-2">
                <textarea
                  value={descriptionValue}
                  onChange={(e) => setDescriptionValue(e.target.value)}
                  rows={2}
                  className="block w-full rounded border border-stone-300 bg-white px-2 py-1 text-sm text-stone-900 focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
                />
                <div className="flex gap-2">
                  <button
                    onClick={handleSaveDescription}
                    className="rounded bg-stone-800 px-2.5 py-1 text-xs font-medium text-white hover:bg-stone-700"
                  >
                    Save
                  </button>
                  <button
                    onClick={() => {
                      setDescriptionValue(section.description ?? "");
                      setEditingDescription(false);
                    }}
                    className="rounded border border-stone-300 px-2.5 py-1 text-xs font-medium text-stone-600 hover:bg-stone-100"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-2">
                <p className="text-sm text-stone-600">
                  {section.description || "(no description)"}
                </p>
                <button
                  onClick={() => setEditingDescription(true)}
                  className="shrink-0 text-xs text-stone-400 hover:text-stone-700"
                >
                  Edit
                </button>
              </div>
            )}
          </div>

          <p className="mt-1 text-xs text-stone-400">
            Key: {section.sectionKey} | Order: {section.order}
          </p>
        </div>

        {/* Remove section button */}
        <div className="shrink-0">
          {confirmingRemove ? (
            <div className="flex items-center gap-1">
              <button
                onClick={handleRemove}
                className="rounded bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700"
              >
                Confirm Delete
              </button>
              <button
                onClick={() => setConfirmingRemove(false)}
                className="rounded border border-stone-300 px-2.5 py-1 text-xs text-stone-600 hover:bg-stone-100"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              onClick={handleRemove}
              className="rounded border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
            >
              Remove Section
            </button>
          )}
        </div>
      </div>

      {/* Markdown content (collapsible) */}
      <div className="mt-4">
        <button
          onClick={() => setContentExpanded(!contentExpanded)}
          className="flex items-center gap-1.5 text-xs font-medium text-stone-600 hover:text-stone-900"
        >
          <svg
            className={`h-3.5 w-3.5 transition-transform ${contentExpanded ? "rotate-90" : ""}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M9 5l7 7-7 7"
            />
          </svg>
          Markdown Content
        </button>

        {contentExpanded && (
          <div className="mt-2">
            {editingContent ? (
              <div className="space-y-2">
                <textarea
                  value={contentValue}
                  onChange={(e) => setContentValue(e.target.value)}
                  rows={12}
                  className="block w-full rounded border border-stone-300 bg-white px-3 py-2 font-mono text-xs text-stone-900 focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
                />
                <div className="flex gap-2">
                  <button
                    onClick={handleSaveContent}
                    className="rounded bg-stone-800 px-2.5 py-1 text-xs font-medium text-white hover:bg-stone-700"
                  >
                    Save
                  </button>
                  <button
                    onClick={() => {
                      setContentValue(section.markdownContent);
                      setEditingContent(false);
                    }}
                    className="rounded border border-stone-300 px-2.5 py-1 text-xs font-medium text-stone-600 hover:bg-stone-100"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="group relative">
                <pre className="overflow-auto rounded border border-stone-100 bg-stone-50 p-3 font-mono text-xs text-stone-800">
                  {section.markdownContent}
                </pre>
                <button
                  onClick={() => setEditingContent(true)}
                  className="absolute right-2 top-2 rounded bg-white px-2 py-0.5 text-xs text-stone-500 opacity-0 shadow-sm transition-opacity hover:text-stone-700 group-hover:opacity-100"
                >
                  Edit
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Definition occurrences */}
      {section.definitionOccurrences.length > 0 && (
        <div className="mt-4">
          <h4 className="text-xs font-medium text-stone-500">
            Definitions ({section.definitionOccurrences.length})
          </h4>
          <div className="mt-2 space-y-2">
            {section.definitionOccurrences.map((occ) => (
              <DefinitionReview
                key={occ._id}
                occurrence={occ}
                onUpdateOccurrence={onUpdateOccurrence}
                onUpdateDefinition={onUpdateDefinition}
                onRemove={onRemoveOccurrence}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
