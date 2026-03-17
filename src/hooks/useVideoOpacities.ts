import { useMemo } from "react";
import { computeVideoOpacities } from "@/lib/video";

export function useVideoOpacities(
  sectionRatios: Map<string, number>,
  videoMap: Record<string, string>
): Map<string, number> {
  return useMemo(
    () => computeVideoOpacities(sectionRatios, videoMap),
    [sectionRatios, videoMap]
  );
}
