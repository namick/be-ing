"use client";

import { useState } from "react";

const saveBtn =
  "rounded bg-ink px-2.5 py-1 font-mono text-[0.625rem] uppercase tracking-[0.1em] text-paper transition-colors hover:bg-night";
const cancelBtn =
  "rounded border border-line px-2.5 py-1 font-mono text-[0.625rem] uppercase tracking-[0.1em] text-ink-muted transition-colors hover:border-line-strong hover:text-ink";
const editBtn =
  "font-mono text-[0.625rem] uppercase tracking-[0.1em] text-ink-faint transition-colors hover:text-ink";
const dangerBtn =
  "rounded border border-line px-2 py-1 font-mono text-[0.625rem] uppercase tracking-[0.1em] text-rubric transition-colors hover:border-rubric";
const confirmDangerBtn =
  "rounded border border-rubric px-2 py-1 font-mono text-[0.625rem] uppercase tracking-[0.1em] text-rubric transition-colors hover:text-rubric-bright";
const fieldLabel =
  "block font-mono text-[0.625rem] uppercase tracking-[0.12em] text-ink-muted";
const fieldClass =
  "mt-1 block w-full rounded border border-line bg-sheet px-2 py-1 font-serif text-sm text-ink focus:border-line-strong focus:outline-none";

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

interface DefinitionReviewProps {
  occurrence: OccurrenceData;
  onUpdateOccurrence: (occurrenceId: string, inContext: string) => void;
  onUpdateDefinition: (
    definitionId: string,
    fields: { term?: string; description?: string },
  ) => void;
  onRemove: (occurrenceId: string) => void;
}

export function DefinitionReview({
  occurrence,
  onUpdateOccurrence,
  onUpdateDefinition,
  onRemove,
}: DefinitionReviewProps) {
  const [editingContext, setEditingContext] = useState(false);
  const [editingDefinition, setEditingDefinition] = useState(false);
  const [contextValue, setContextValue] = useState(occurrence.inContext);
  const [termValue, setTermValue] = useState(occurrence.definition.term);
  const [descriptionValue, setDescriptionValue] = useState(
    occurrence.definition.description,
  );
  const [confirmingRemove, setConfirmingRemove] = useState(false);

  function handleSaveContext() {
    onUpdateOccurrence(occurrence._id, contextValue);
    setEditingContext(false);
  }

  function handleSaveDefinition() {
    onUpdateDefinition(occurrence.definition._id, {
      term: termValue,
      description: descriptionValue,
    });
    setEditingDefinition(false);
  }

  function handleRemove() {
    if (confirmingRemove) {
      onRemove(occurrence._id);
      setConfirmingRemove(false);
    } else {
      setConfirmingRemove(true);
    }
  }

  return (
    <div className="rounded-md border border-line bg-vellum/50 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          {/* Term and general definition */}
          {editingDefinition ? (
            <div className="space-y-2">
              <div>
                <label className={fieldLabel}>Term</label>
                <input
                  type="text"
                  value={termValue}
                  onChange={(e) => setTermValue(e.target.value)}
                  className={fieldClass}
                />
              </div>
              <div>
                <label className={fieldLabel}>General definition</label>
                <textarea
                  value={descriptionValue}
                  onChange={(e) => setDescriptionValue(e.target.value)}
                  rows={2}
                  className={fieldClass}
                />
              </div>
              <div className="flex gap-2">
                <button onClick={handleSaveDefinition} className={saveBtn}>
                  Save
                </button>
                <button
                  onClick={() => {
                    setTermValue(occurrence.definition.term);
                    setDescriptionValue(occurrence.definition.description);
                    setEditingDefinition(false);
                  }}
                  className={cancelBtn}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div>
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="font-serif text-sm font-medium text-ink">
                  {occurrence.definition.term}
                </span>
                <span className="rounded border border-line px-1.5 py-0.5 font-mono text-[0.625rem] uppercase tracking-[0.08em] text-ink-faint">
                  {occurrence.definition.type}
                </span>
                <button
                  onClick={() => setEditingDefinition(true)}
                  className={editBtn}
                >
                  Edit
                </button>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                {occurrence.definition.description}
              </p>
            </div>
          )}

          {/* In-context explanation */}
          <div className="mt-3">
            <label className={fieldLabel}>In-context explanation</label>
            {editingContext ? (
              <div className="mt-1 space-y-2">
                <textarea
                  value={contextValue}
                  onChange={(e) => setContextValue(e.target.value)}
                  rows={2}
                  className={fieldClass}
                />
                <div className="flex gap-2">
                  <button onClick={handleSaveContext} className={saveBtn}>
                    Save
                  </button>
                  <button
                    onClick={() => {
                      setContextValue(occurrence.inContext);
                      setEditingContext(false);
                    }}
                    className={cancelBtn}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-1 flex items-start gap-2.5">
                <p className="text-sm leading-relaxed text-ink">
                  {occurrence.inContext}
                </p>
                <button
                  onClick={() => setEditingContext(true)}
                  className={`shrink-0 ${editBtn}`}
                >
                  Edit
                </button>
              </div>
            )}
          </div>

          <p className="mt-2.5 font-mono text-[0.625rem] tracking-[0.08em] text-ink-faint">
            anchor: {occurrence.anchorId}
          </p>
        </div>

        {/* Remove button */}
        <div className="shrink-0">
          {confirmingRemove ? (
            <div className="flex items-center gap-1.5">
              <button onClick={handleRemove} className={confirmDangerBtn}>
                Confirm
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
              Remove
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
