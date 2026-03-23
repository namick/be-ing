"use client";

import React, { useRef, useEffect, useState } from "react";

const FADE_DURATION = 2.5; // seconds before end to start crossfade

/**
 * Renders two copies of a video and crossfades between them at the loop
 * point so there's no harsh jump when the video restarts.
 *
 * The section-level opacity (scroll-driven) is applied to a wrapper div
 * with a slow CSS transition. The loop crossfade is handled by directly
 * manipulating video element styles via rAF — no CSS transition, no React
 * state updates during the fade — so it's perfectly smooth.
 */
function CrossfadeVideo({ src, opacity }: { src: string; opacity: number }) {
  const videoA = useRef<HTMLVideoElement>(null);
  const videoB = useRef<HTMLVideoElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<"a" | "b">("a");
  const fadingRef = useRef(false);

  useEffect(() => {
    const a = videoA.current;
    const b = videoB.current;
    if (!a || !b) return;

    let rafId: number;

    const applyFade = (fadeFactor: number) => {
      // fadeFactor: 1 = outgoing fully visible, 0 = outgoing gone
      // Outgoing fades to black, incoming fades from black.
      // Both go through the black container background — no white bleed.
      const outgoing = activeRef.current === "a" ? a : b;
      const incoming = activeRef.current === "a" ? b : a;
      outgoing.style.opacity = String(fadeFactor);
      incoming.style.opacity = String(1 - fadeFactor);
    };

    const tick = () => {
      const active = activeRef.current === "a" ? a : b;
      const standby = activeRef.current === "a" ? b : a;

      if (active.duration && !active.paused) {
        const timeLeft = active.duration - active.currentTime;

        if (timeLeft <= FADE_DURATION && active.duration > FADE_DURATION * 2) {
          fadingRef.current = true;
          const linear = 1 - timeLeft / FADE_DURATION;
          const eased = linear * linear * (3 - 2 * linear); // smoothstep
          applyFade(1 - eased);

          if (standby.paused) {
            standby.currentTime = 0;
            standby.play().catch(() => {});
          }
        } else if (fadingRef.current) {
          // Fade just finished (after swap) — ensure clean state
          fadingRef.current = false;
          applyFade(1);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    const handleEnded = () => {
      const old = activeRef.current === "a" ? a : b;
      activeRef.current = activeRef.current === "a" ? "b" : "a";
      applyFade(1);
      old.currentTime = 0;
      old.pause();
    };

    a.addEventListener("ended", handleEnded);
    b.addEventListener("ended", handleEnded);
    // Set initial state: A visible, B hidden
    a.style.opacity = "1";
    b.style.opacity = "0";
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      a.removeEventListener("ended", handleEnded);
      b.removeEventListener("ended", handleEnded);
    };
  }, []);

  return (
    <div
      ref={wrapperRef}
      className="absolute inset-0"
      style={{ opacity, transition: "opacity 1.5s ease" }}
    >
      <video
        ref={videoA}
        src={src}
        autoPlay
        muted
        playsInline
        className="video-bg"
      />
      <video
        ref={videoB}
        src={src}
        muted
        playsInline
        preload="auto"
        className="video-bg"
      />
    </div>
  );
}

export function VideoBackground({
  videoOpacities,
  title,
  description,
}: {
  videoOpacities: Map<string, number>;
  title: string;
  description: string;
}) {
  // Track all video srcs that have ever been visible so they stay in the DOM.
  // Updated during render (React-recommended pattern for deriving state from props).
  const [seenSrcs, setSeenSrcs] = useState<Set<string>>(() => new Set());
  let hasNewSrcs = false;
  for (const [src, opacity] of videoOpacities) {
    if (opacity > 0 && !seenSrcs.has(src)) {
      hasNewSrcs = true;
      break;
    }
  }
  if (hasNewSrcs) {
    const next = new Set(seenSrcs);
    for (const [src, opacity] of videoOpacities) {
      if (opacity > 0) next.add(src);
    }
    setSeenSrcs(next);
  }

  // Render all seen videos — CSS transition handles the section crossfade
  const allSrcs = [...seenSrcs];

  return (
    <div className="video-bg-container">
      {allSrcs.map((src) => (
        <CrossfadeVideo
          key={src}
          src={src}
          opacity={videoOpacities.get(src) ?? 0}
        />
      ))}
      {title && (
        <div className="video-overlay-text">
          <h2 className="video-title">{title}</h2>
          {description && <p className="video-description">{description}</p>}
        </div>
      )}
    </div>
  );
}
