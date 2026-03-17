import { useState, useCallback, useRef } from "react";

export function useDefinitionDismiss(
  scrollContainerRef: React.RefObject<HTMLDivElement | null>,
  containerHeight: number
): {
  activeId: string | null;
  activateDefinition: (id: string) => void;
  dismissDefinition: () => void;
  checkScrollDismiss: () => void;
} {
  const [activeId, setActiveId] = useState<string | null>(null);
  const defScrollOrigin = useRef<number | null>(null);

  const activateDefinition = useCallback(
    (id: string) => {
      setActiveId(id);
      defScrollOrigin.current = scrollContainerRef.current?.scrollTop ?? null;
    },
    [scrollContainerRef]
  );

  const dismissDefinition = useCallback(() => {
    setActiveId(null);
    defScrollOrigin.current = null;
  }, []);

  const checkScrollDismiss = useCallback(() => {
    if (defScrollOrigin.current === null) return;
    const currentScroll = scrollContainerRef.current?.scrollTop ?? 0;
    const distance = Math.abs(currentScroll - defScrollOrigin.current);
    if (distance > 1.5 * containerHeight) {
      setActiveId(null);
      defScrollOrigin.current = null;
    }
  }, [scrollContainerRef, containerHeight]);

  return { activeId, activateDefinition, dismissDefinition, checkScrollDismiss };
}
