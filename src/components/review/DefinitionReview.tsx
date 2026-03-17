"use client";

import { useState } from "react";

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
    <div className="rounded-md border border-stone-150 bg-stone-50 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          {/* Term and general definition */}
          {editingDefinition ? (
            <div className="space-y-2">
              <div>
                <label className="block text-xs font-medium text-stone-500">
                  Term
                </label>
                <input
                  type="text"
                  value={termValue}
                  onChange={(e) => setTermValue(e.target.value)}
                  className="mt-0.5 block w-full rounded border border-stone-300 bg-white px-2 py-1 text-sm text-stone-900 focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-500">
                  General Definition
                </label>
                <textarea
                  value={descriptionValue}
                  onChange={(e) => setDescriptionValue(e.target.value)}
                  rows={2}
                  className="mt-0.5 block w-full rounded border border-stone-300 bg-white px-2 py-1 text-sm text-stone-900 focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
                />
              </div>
              <div className="flex gap-2">
                <button
                  onClick={handleSaveDefinition}
                  className="rounded bg-stone-800 px-2.5 py-1 text-xs font-medium text-white hover:bg-stone-700"
                >
                  Save
                </button>
                <button
                  onClick={() => {
                    setTermValue(occurrence.definition.term);
                    setDescriptionValue(occurrence.definition.description);
                    setEditingDefinition(false);
                  }}
                  className="rounded border border-stone-300 px-2.5 py-1 text-xs font-medium text-stone-600 hover:bg-stone-100"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-stone-900">
                  {occurrence.definition.term}
                </span>
                <span className="rounded bg-stone-200 px-1.5 py-0.5 text-xs text-stone-500">
                  {occurrence.definition.type}
                </span>
                <button
                  onClick={() => setEditingDefinition(true)}
                  className="text-xs text-stone-400 hover:text-stone-700"
                >
                  Edit
                </button>
              </div>
              <p className="mt-1 text-sm text-stone-600">
                {occurrence.definition.description}
              </p>
            </div>
          )}

          {/* In-context explanation */}
          <div className="mt-3">
            <label className="block text-xs font-medium text-stone-500">
              In-context explanation
            </label>
            {editingContext ? (
              <div className="mt-1 space-y-2">
                <textarea
                  value={contextValue}
                  onChange={(e) => setContextValue(e.target.value)}
                  rows={2}
                  className="block w-full rounded border border-stone-300 bg-white px-2 py-1 text-sm text-stone-900 focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
                />
                <div className="flex gap-2">
                  <button
                    onClick={handleSaveContext}
                    className="rounded bg-stone-800 px-2.5 py-1 text-xs font-medium text-white hover:bg-stone-700"
                  >
                    Save
                  </button>
                  <button
                    onClick={() => {
                      setContextValue(occurrence.inContext);
                      setEditingContext(false);
                    }}
                    className="rounded border border-stone-300 px-2.5 py-1 text-xs font-medium text-stone-600 hover:bg-stone-100"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-0.5 flex items-start gap-2">
                <p className="text-sm text-stone-700">
                  {occurrence.inContext}
                </p>
                <button
                  onClick={() => setEditingContext(true)}
                  className="shrink-0 text-xs text-stone-400 hover:text-stone-700"
                >
                  Edit
                </button>
              </div>
            )}
          </div>

          <p className="mt-2 text-xs text-stone-400">
            Anchor: {occurrence.anchorId}
          </p>
        </div>

        {/* Remove button */}
        <div className="shrink-0">
          {confirmingRemove ? (
            <div className="flex items-center gap-1">
              <button
                onClick={handleRemove}
                className="rounded bg-red-600 px-2 py-1 text-xs font-medium text-white hover:bg-red-700"
              >
                Confirm
              </button>
              <button
                onClick={() => setConfirmingRemove(false)}
                className="rounded border border-stone-300 px-2 py-1 text-xs text-stone-600 hover:bg-stone-100"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              onClick={handleRemove}
              className="rounded border border-red-200 px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
            >
              Remove
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
