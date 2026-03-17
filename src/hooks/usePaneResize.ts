import { useState, useCallback } from "react";

export function usePaneResize(initialRatio: number = 0.45): {
  topPaneRatio: number;
  handlePaneResize: (clientY: number) => void;
} {
  const [topPaneRatio, setTopPaneRatio] = useState(initialRatio);

  const handlePaneResize = useCallback((clientY: number) => {
    setTopPaneRatio(Math.min(0.8, Math.max(0.2, clientY / window.innerHeight)));
  }, []);

  return { topPaneRatio, handlePaneResize };
}
