import { renderHook } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { useVideoOpacities } from "./useVideoOpacities";

describe("useVideoOpacities", () => {
  it("returns empty map for empty inputs", () => {
    const { result } = renderHook(() =>
      useVideoOpacities(new Map(), {})
    );

    expect(result.current.size).toBe(0);
  });

  it("computes correct opacities for given ratios and video map", () => {
    const sectionRatios = new Map([
      ["s1", 0.8],
      ["s2", 0.2],
    ]);
    const videoMap = { s1: "video-a.mp4", s2: "video-b.mp4" };

    const { result } = renderHook(() =>
      useVideoOpacities(sectionRatios, videoMap)
    );

    // s1 has ratio 0.8 which is max -> smoothstep(1) = 1
    expect(result.current.get("video-a.mp4")).toBe(1);
    // s2 has ratio 0.2 -> smoothstep(0.2/0.8) = smoothstep(0.25) = 0.15625
    expect(result.current.get("video-b.mp4")).toBe(0.15625);
  });

  it("memoizes result when inputs are unchanged", () => {
    const sectionRatios = new Map([["s1", 0.5]]);
    const videoMap = { s1: "video.mp4" };

    const { result, rerender } = renderHook(() =>
      useVideoOpacities(sectionRatios, videoMap)
    );

    const first = result.current;
    rerender();
    const second = result.current;

    expect(first).toBe(second);
  });
});
