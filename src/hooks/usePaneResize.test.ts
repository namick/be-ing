import { renderHook, act } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { usePaneResize } from "./usePaneResize";

describe("usePaneResize", () => {
  it("default ratio is 0.45", () => {
    const { result } = renderHook(() => usePaneResize());
    expect(result.current.topPaneRatio).toBe(0.45);
  });

  it("accepts a custom initial ratio", () => {
    const { result } = renderHook(() => usePaneResize(0.6));
    expect(result.current.topPaneRatio).toBe(0.6);
  });

  it("handlePaneResize updates ratio", () => {
    // window.innerHeight defaults to 768 in jsdom
    const { result } = renderHook(() => usePaneResize());

    act(() => {
      // clientY = 384 -> 384/768 = 0.5
      result.current.handlePaneResize(384);
    });

    expect(result.current.topPaneRatio).toBe(0.5);
  });

  it("clamps ratio to minimum 0.2", () => {
    const { result } = renderHook(() => usePaneResize());

    act(() => {
      // clientY = 0 -> 0/768 = 0, clamped to 0.2
      result.current.handlePaneResize(0);
    });

    expect(result.current.topPaneRatio).toBe(0.2);
  });

  it("clamps ratio to maximum 0.8", () => {
    const { result } = renderHook(() => usePaneResize());

    act(() => {
      // clientY = 768 -> 768/768 = 1.0, clamped to 0.8
      result.current.handlePaneResize(768);
    });

    expect(result.current.topPaneRatio).toBe(0.8);
  });
});
