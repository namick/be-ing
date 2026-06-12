"use client";

import { useState } from "react";
import { DefinitionReview } from "./DefinitionReview";

const saveBtn =
  "rounded bg-ink px-2.5 py-1 font-mono text-[0.625rem] uppercase tracking-[0.1em] text-paper transition-colors hover:bg-night";
const cancelBtn =
  "rounded border border-line px-2.5 py-1 font-mono text-[0.625rem] uppercase tracking-[0.1em] text-ink-muted transition-colors hover:border-line-strong hover:text-ink";
const editBtn =
  "font-mono text-[0.625rem] uppercase tracking-[0.1em] text-ink-faint transition-colors hover:text-ink";
const dangerBtn =
  "rounded border border-line px-2.5 py-1 font-mono text-[0.625rem] uppercase tracking-[0.1em] text-rubric transition-colors hover:border-rubric";
const confirmDangerBtn =
  "rounded border border-rubric px-2.5 py-1 font-mono text-[0.625rem] uppercase tracking-[0.1em] text-rubric transition-colors hover:text-rubric-bright";
const fieldClass =
  "block w-full rounded border border-line bg-sheet px-2 py-1 font-serif text-sm text-ink focus:border-line-strong focus:outline-none";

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
    <div className="rounded-md border border-line bg-sheet p-5">
      {/* Section header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-56">
          {/* Title */}
          {editingTitle ? (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={titleValue}
                onChange={(e) => setTitleValue(e.target.value)}
                className={fieldClass}
              />
              <button onClick={handleSaveTitle} className={`shrink-0 ${saveBtn}`}>
                Save
              </button>
              <button
                onClick={() => {
                  setTitleValue(section.title ?? "");
                  setEditingTitle(false);
                }}
                className={`shrink-0 ${cancelBtn}`}
              >
                Cancel
              </button>
            </div>
          ) : (
            <div className="flex items-baseline gap-2.5">
              <h3 className="font-serif text-base font-medium tracking-tight text-ink">
                {section.title || "(untitled)"}
              </h3>
              <button onClick={() => setEditingTitle(true)} className={editBtn}>
                Edit
              </button>
            </div>
          )}

          {/* Description */}
          <div className="mt-1.5">
            {editingDescription ? (
              <div className="space-y-2">
                <textarea
                  value={descriptionValue}
                  onChange={(e) => setDescriptionValue(e.target.value)}
                  rows={2}
                  className={fieldClass}
                />
                <div className="flex gap-2">
                  <button onClick={handleSaveDescription} className={saveBtn}>
                    Save
                  </button>
                  <button
                    onClick={() => {
                      setDescriptionValue(section.description ?? "");
                      setEditingDescription(false);
                    }}
                    className={cancelBtn}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-2.5">
                <p className="text-sm leading-relaxed text-ink-muted">
                  {section.description || "(no description)"}
                </p>
                <button
                  onClick={() => setEditingDescription(true)}
                  className={`shrink-0 ${editBtn}`}
                >
                  Edit
                </button>
              </div>
            )}
          </div>

          <p className="mt-2 font-mono text-[0.625rem] tracking-[0.08em] text-ink-faint">
            key: {section.sectionKey} · order: {section.order}
          </p>
        </div>

        {/* Remove section button */}
        <div className="shrink-0">
          {confirmingRemove ? (
            <div className="flex items-center gap-1.5">
              <button onClick={handleRemove} className={confirmDangerBtn}>
                Confirm delete
              </button>
              <button
                onClick={() => setConfirmingRemove(false)}
                className={cancelBtn}
              >
                Cancel
              </button>
            </div>
          ) : (
            <button onClick={handleRemove} className={dangerBtn}>
              Remove section
            </button>
          )}
        </div>
      </div>

      {/* Markdown content (collapsible) */}
      <div className="mt-4">
        <button
          onClick={() => setContentExpanded(!contentExpanded)}
          className="flex items-center gap-1.5 font-mono text-[0.6875rem] uppercase tracking-[0.12em] text-ink-muted transition-colors hover:text-ink"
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
          Markdown content
        </button>

        {contentExpanded && (
          <div className="mt-2">
            {editingContent ? (
              <div className="space-y-2">
                <textarea
                  value={contentValue}
                  onChange={(e) => setContentValue(e.target.value)}
                  rows={12}
                  className="block w-full rounded border border-line bg-sheet px-3 py-2 font-mono text-xs leading-relaxed text-ink focus:border-line-strong focus:outline-none"
                />
                <div className="flex gap-2">
                  <button onClick={handleSaveContent} className={saveBtn}>
                    Save
                  </button>
                  <button
                    onClick={() => {
                      setContentValue(section.markdownContent);
                      setEditingContent(false);
                    }}
                    className={cancelBtn}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="group relative">
                <pre className="overflow-auto rounded border border-line bg-vellum/60 p-3 font-mono text-xs leading-relaxed text-ink">
                  {section.markdownContent}
                </pre>
                <button
                  onClick={() => setEditingContent(true)}
                  className="absolute right-2 top-2 rounded border border-line bg-sheet px-2 py-0.5 font-mono text-[0.625rem] uppercase tracking-[0.1em] text-ink-muted opacity-0 transition-opacity hover:text-ink group-hover:opacity-100"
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
        <div className="mt-5 border-t border-line pt-4">
          <h4 className="font-mono text-[0.6875rem] uppercase tracking-[0.12em] text-ink-muted">
            Definitions ({section.definitionOccurrences.length})
          </h4>
          <div className="mt-3 space-y-2">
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
