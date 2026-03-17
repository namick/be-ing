"use client";

import { useQuery, useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useState, useCallback } from "react";
import type { Id } from "../../convex/_generated/dataModel";

interface SelectionState {
  startOffset: number;
  endOffset: number;
  text: string;
  position: { top: number; left: number };
}

export function useHighlights(sectionId: Id<"sections"> | undefined) {
  const [selectionState, setSelectionState] = useState<SelectionState | null>(
    null,
  );

  const highlights = useQuery(
    api.highlights.listBySection,
    sectionId ? { sectionId } : "skip",
  );

  const createMutation = useMutation(api.highlights.create);
  const updateMutation = useMutation(api.highlights.update);
  const removeMutation = useMutation(api.highlights.remove);

  const createHighlight = useCallback(
    async (
      startOffset: number,
      endOffset: number,
      highlightedText: string,
      note?: string,
      color?: string,
    ) => {
      if (!sectionId) return;
      await createMutation({
        sectionId,
        startOffset,
        endOffset,
        highlightedText,
        note,
        color,
      });
      setSelectionState(null);
    },
    [sectionId, createMutation],
  );

  const updateHighlight = useCallback(
    async (
      highlightId: Id<"highlights">,
      updates: { note?: string; color?: string; isPublic?: boolean },
    ) => {
      await updateMutation({ highlightId, ...updates });
    },
    [updateMutation],
  );

  const removeHighlight = useCallback(
    async (highlightId: Id<"highlights">) => {
      await removeMutation({ highlightId });
    },
    [removeMutation],
  );

  return {
    highlights: highlights ?? [],
    createHighlight,
    updateHighlight,
    removeHighlight,
    selectionState,
    setSelectionState,
  };
}
