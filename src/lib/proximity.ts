export function computeProximity(
  mouseX: number,
  mouseY: number,
  elementRect: { left: number; top: number; width: number; height: number },
  radius: number = 120
): number {
  const centerX = elementRect.left + elementRect.width / 2;
  const centerY = elementRect.top + elementRect.height / 2;
  const dx = mouseX - centerX;
  const dy = mouseY - centerY;
  const distance = Math.sqrt(dx * dx + dy * dy);
  return Math.max(0, 1 - distance / radius);
}
