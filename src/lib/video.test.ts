import { describe, it, expect } from "vitest";
import {
  computeVideoOpacities,
  hashString,
  getRandomVideo,
} from "@/lib/video";

describe("computeVideoOpacities", () => {
  it("returns empty map for empty inputs", () => {
    const result = computeVideoOpacities(new Map(), {});
    expect(result.size).toBe(0);
  });

  it("returns opacity 1 for single section with ratio 1", () => {
    const sectionRatios = new Map([["intro", 1]]);
    const videoMap = { intro: "video-a.mp4" };
    const result = computeVideoOpacities(sectionRatios, videoMap);
    expect(result.get("video-a.mp4")).toBe(1);
  });

  it("adds up opacities for two sections mapped to the same video", () => {
    const sectionRatios = new Map([
      ["s1", 0.5],
      ["s2", 0.5],
    ]);
    const videoMap = { s1: "video-a.mp4", s2: "video-a.mp4" };
    const result = computeVideoOpacities(sectionRatios, videoMap);
    expect(result.get("video-a.mp4")).toBe(1);
  });

  it("normalizes two sections mapped to different videos", () => {
    const sectionRatios = new Map([
      ["s1", 0.8],
      ["s2", 0.4],
    ]);
    const videoMap = { s1: "video-a.mp4", s2: "video-b.mp4" };
    const result = computeVideoOpacities(sectionRatios, videoMap);
    expect(result.get("video-a.mp4")).toBe(1);
    expect(result.get("video-b.mp4")).toBe(0.5);
  });

  it("returns all zeros when all ratios are zero", () => {
    const sectionRatios = new Map([
      ["s1", 0],
      ["s2", 0],
    ]);
    const videoMap = { s1: "video-a.mp4", s2: "video-b.mp4" };
    const result = computeVideoOpacities(sectionRatios, videoMap);
    expect(result.get("video-a.mp4")).toBe(0);
    expect(result.get("video-b.mp4")).toBe(0);
  });

  it("normalizes multiple sections with varying ratios correctly", () => {
    const sectionRatios = new Map([
      ["s1", 0.2],
      ["s2", 0.6],
      ["s3", 0.3],
    ]);
    const videoMap = {
      s1: "video-a.mp4",
      s2: "video-a.mp4",
      s3: "video-b.mp4",
    };
    const result = computeVideoOpacities(sectionRatios, videoMap);
    // video-a accumulates 0.2 + 0.6 = 0.8, video-b = 0.3
    // max = 0.8, so video-a = smoothstep(1) = 1
    // video-b = smoothstep(0.3/0.8) = smoothstep(0.375) ≈ 0.3164
    expect(result.get("video-a.mp4")).toBe(1);
    expect(result.get("video-b.mp4")).toBeCloseTo(0.3164, 3);
  });
});

describe("hashString", () => {
  it("returns a non-negative number", () => {
    expect(hashString("test")).toBeGreaterThanOrEqual(0);
  });

  it("is deterministic", () => {
    expect(hashString("hello")).toBe(hashString("hello"));
  });

  it("returns different hashes for different strings", () => {
    expect(hashString("abc")).not.toBe(hashString("xyz"));
  });
});

describe("getRandomVideo", () => {
  const videos = ["a.mp4", "b.mp4", "c.mp4"];

  it("returns the same video for the same section id", () => {
    const v1 = getRandomVideo("section-1", videos);
    const v2 = getRandomVideo("section-1", videos);
    expect(v1).toBe(v2);
  });

  it("may return different videos for different section ids", () => {
    // With enough different inputs, at least some should differ
    const results = new Set(
      ["a", "b", "c", "d", "e", "f", "g", "h"].map((id) =>
        getRandomVideo(id, videos)
      )
    );
    expect(results.size).toBeGreaterThan(1);
  });

  it("works with any size video array", () => {
    const single = ["only.mp4"];
    expect(getRandomVideo("anything", single)).toBe("only.mp4");

    const large = Array.from({ length: 100 }, (_, i) => `v${i}.mp4`);
    const result = getRandomVideo("test", large);
    expect(large).toContain(result);
  });
});
