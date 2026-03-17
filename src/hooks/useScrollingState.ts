import { useRef, useCallback } from "react";

export function useScrollingState(): {
  isScrollingRef: React.RefObject<boolean>;
  markScrolling: () => void;
} {
  const isScrollingRef = useRef(false);
  const scrollTimeoutRef = useRef<number>(0);

  const markScrolling = useCallback(() => {
    isScrollingRef.current = true;
    clearTimeout(scrollTimeoutRef.current);
    scrollTimeoutRef.current = window.setTimeout(() => {
      isScrollingRef.current = false;
    }, 150);
  }, []);

  return { isScrollingRef, markScrolling };
}
