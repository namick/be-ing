export function computeVideoOpacities(
  sectionRatios: Map<string, number>,
  videoMap: Record<string, string>
): Map<string, number> {
  const accumulated = new Map<string, number>();

  for (const [sectionId, ratio] of sectionRatios) {
    const videoSrc = videoMap[sectionId];
    if (videoSrc === undefined) continue;
    accumulated.set(videoSrc, (accumulated.get(videoSrc) ?? 0) + ratio);
  }

  const max = Math.max(0, ...accumulated.values());

  const result = new Map<string, number>();
  for (const [src, value] of accumulated) {
    result.set(src, max === 0 ? 0 : value / max);
  }

  return result;
}

export function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = hash * 31 + str.charCodeAt(i);
  }
  return Math.abs(hash);
}

export function getRandomVideo(
  sectionId: string,
  availableVideos: string[]
): string {
  const index = hashString(sectionId) % availableVideos.length;
  return availableVideos[index];
}
