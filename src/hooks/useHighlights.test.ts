import { renderHook, act } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";

// Mock convex/react to avoid needing a real provider
vi.mock("convex/react", () => ({
  useQuery: () => [],
  useMutation: () => vi.fn(),
}));

// Import after mocking
import { useHighlights } from "./useHighlights";

describe("useHighlights", () => {
  it("initializes with empty highlights and null selection", () => {
    const { result } = renderHook(() => useHighlights(undefined));

    expect(result.current.highlights).toEqual([]);
    expect(result.current.selectionState).toBeNull();
  });

  it("manages selection state", () => {
    const { result } = renderHook(() => useHighlights(undefined));

    act(() => {
      result.current.setSelectionState({
        startOffset: 0,
        endOffset: 10,
        text: "Some text",
        position: { top: 100, left: 200 },
      });
    });

    expect(result.current.selectionState).toEqual({
      startOffset: 0,
      endOffset: 10,
      text: "Some text",
      position: { top: 100, left: 200 },
    });
  });

  it("clears selection state", () => {
    const { result } = renderHook(() => useHighlights(undefined));

    act(() => {
      result.current.setSelectionState({
        startOffset: 0,
        endOffset: 10,
        text: "Some text",
        position: { top: 100, left: 200 },
      });
    });

    act(() => {
      result.current.setSelectionState(null);
    });

    expect(result.current.selectionState).toBeNull();
  });

  it("exposes createHighlight, updateHighlight, removeHighlight functions", () => {
    const { result } = renderHook(() => useHighlights(undefined));

    expect(typeof result.current.createHighlight).toBe("function");
    expect(typeof result.current.updateHighlight).toBe("function");
    expect(typeof result.current.removeHighlight).toBe("function");
  });
});
