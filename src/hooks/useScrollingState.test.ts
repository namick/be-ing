import { renderHook, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { useScrollingState } from "./useScrollingState";

describe("useScrollingState", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("isScrollingRef starts as false", () => {
    const { result } = renderHook(() => useScrollingState());
    expect(result.current.isScrollingRef.current).toBe(false);
  });

  it("markScrolling sets isScrollingRef to true", () => {
    const { result } = renderHook(() => useScrollingState());

    act(() => {
      result.current.markScrolling();
    });

    expect(result.current.isScrollingRef.current).toBe(true);
  });

  it("after 150ms isScrollingRef resets to false", () => {
    const { result } = renderHook(() => useScrollingState());

    act(() => {
      result.current.markScrolling();
    });

    expect(result.current.isScrollingRef.current).toBe(true);

    act(() => {
      vi.advanceTimersByTime(150);
    });

    expect(result.current.isScrollingRef.current).toBe(false);
  });
});
