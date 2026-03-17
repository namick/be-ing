"use client";

import React from "react";

export function MobileResizeHandle({
  onResize,
}: {
  onResize: (clientY: number) => void;
}) {
  return (
    <div
      className="order-2 md:hidden flex items-center justify-center cursor-ns-resize touch-none py-1 bg-stone-100"
      onPointerDown={(e) => {
        e.preventDefault();
        const el = e.currentTarget;
        el.setPointerCapture(e.pointerId);
        const onMove = (ev: PointerEvent) => onResize(ev.clientY);
        const onUp = () => {
          el.removeEventListener("pointermove", onMove);
          el.removeEventListener("pointerup", onUp);
        };
        el.addEventListener("pointermove", onMove);
        el.addEventListener("pointerup", onUp);
      }}
    >
      <div className="w-8 h-1 bg-stone-300 rounded-full" />
    </div>
  );
}
