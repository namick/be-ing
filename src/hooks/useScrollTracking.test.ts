import { renderHook } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { useScrollTracking } from "./useScrollTracking";
import React from "react";

describe("useScrollTracking", () => {
  it("returns null activeSectionId and empty ratios when no sections", () => {
    const scrollContainerRef = { current: document.createElement("div") };
    const sectionRefsMap = { current: new Map<string, HTMLDivElement>() };

    const { result } = renderHook(() =>
      useScrollTracking(scrollContainerRef, sectionRefsMap, [])
    );

    expect(result.current.activeSectionId).toBeNull();
    expect(result.current.sectionRatios.size).toBe(0);
  });

  it("initializes without errors when given section ids", () => {
    const container = document.createElement("div");
    const scrollContainerRef = { current: container };
    const sectionRefsMap = { current: new Map<string, HTMLDivElement>() };

    const section = document.createElement("div");
    sectionRefsMap.current.set("s1", section);

    const { result } = renderHook(() =>
      useScrollTracking(scrollContainerRef, sectionRefsMap, ["s1"])
    );

    // Should initialize without throwing; ratios computed (likely 0 in jsdom)
    expect(result.current.sectionRatios).toBeInstanceOf(Map);
  });
});
