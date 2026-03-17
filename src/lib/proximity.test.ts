import { describe, it, expect } from "vitest";
import { computeProximity } from "@/lib/proximity";

describe("computeProximity", () => {
  const rect = { left: 100, top: 100, width: 200, height: 100 };
  // center is at (200, 150)

  it("returns 1 when mouse is at center of element", () => {
    expect(computeProximity(200, 150, rect, 120)).toBe(1);
  });

  it("returns 0 when mouse is exactly at radius distance", () => {
    // 120px to the right of center: (320, 150)
    expect(computeProximity(320, 150, rect, 120)).toBeCloseTo(0);
  });

  it("returns 0 when mouse is beyond radius", () => {
    expect(computeProximity(500, 500, rect, 120)).toBe(0);
  });

  it("returns approximately 0.5 when mouse is halfway", () => {
    // 60px to the right of center: (260, 150)
    expect(computeProximity(260, 150, rect, 120)).toBeCloseTo(0.5);
  });

  it("uses default radius of 120px", () => {
    // 60px away should give 0.5 with default radius
    expect(computeProximity(260, 150, rect)).toBeCloseTo(0.5);
  });
});
