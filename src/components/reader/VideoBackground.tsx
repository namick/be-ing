"use client";

import React, { useRef, useEffect, useCallback, useState } from "react";

const FADE_DURATION = 2.5; // seconds before end to start crossfade

/**
 * Renders two copies of a video and crossfades between them at the loop point
 * so there's no harsh jump when the video restarts.
 */
function CrossfadeVideo({ src, opacity }: { src: string; opacity: number }) {
  const videoA = useRef<HTMLVideoElement>(null);
  const videoB = useRef<HTMLVideoElement>(null);
  const [fadeFactor, setFadeFactor] = useState(1);
  const [activeSlot, setActiveSlot] = useState<"a" | "b">("a");
  const activeRef = useRef<"a" | "b">("a");

  const handleTimeUpdate = useCallback(() => {
    const active = activeRef.current === "a" ? videoA.current : videoB.current;
    const standby = activeRef.current === "a" ? videoB.current : videoA.current;
    if (!active || !standby) return;

    const timeLeft = active.duration - active.currentTime;

    if (timeLeft <= FADE_DURATION && active.duration > FADE_DURATION * 2) {
      // Fade out the active video with ease-in-out curve
      const linear = 1 - timeLeft / FADE_DURATION;
      const eased = linear * linear * (3 - 2 * linear); // smoothstep
      setFadeFactor(1 - eased);

      // Start the standby video near the beginning
      if (standby.paused) {
        standby.currentTime = 0;
        standby.play().catch(() => {});
      }
    } else if (active.currentTime < 0.1) {
      // Just looped — swap roles
      setFadeFactor(1);
    }
  }, []);

  const handleEnded = useCallback(() => {
    const active = activeRef.current === "a" ? videoA.current : videoB.current;
    const standby = activeRef.current === "a" ? videoB.current : videoA.current;
    if (!active || !standby) return;

    // Swap: standby becomes active
    const next = activeRef.current === "a" ? "b" : "a";
    activeRef.current = next;
    setActiveSlot(next);
    setFadeFactor(1);

    // Reset the old active to beginning for next cycle
    active.currentTime = 0;
    active.pause();
  }, []);

  useEffect(() => {
    const a = videoA.current;
    if (!a) return;

    a.addEventListener("timeupdate", handleTimeUpdate);
    a.addEventListener("ended", handleEnded);
    return () => {
      a.removeEventListener("timeupdate", handleTimeUpdate);
      a.removeEventListener("ended", handleEnded);
    };
  }, [handleTimeUpdate, handleEnded]);

  useEffect(() => {
    const b = videoB.current;
    if (!b) return;

    b.addEventListener("timeupdate", handleTimeUpdate);
    b.addEventListener("ended", handleEnded);
    return () => {
      b.removeEventListener("timeupdate", handleTimeUpdate);
      b.removeEventListener("ended", handleEnded);
    };
  }, [handleTimeUpdate, handleEnded]);

  const aIsActive = activeSlot === "a";
  const aOpacity = aIsActive ? fadeFactor : 1 - fadeFactor;
  const bOpacity = aIsActive ? 1 - fadeFactor : fadeFactor;

  return (
    <>
      <video
        ref={videoA}
        src={src}
        autoPlay
        muted
        playsInline
        className="video-bg"
        style={{ opacity: opacity * aOpacity }}
      />
      <video
        ref={videoB}
        src={src}
        muted
        playsInline
        preload="auto"
        className="video-bg"
        style={{ opacity: opacity * bOpacity }}
      />
    </>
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
  const hasAnyVideo = allSrcs.some((src) => (videoOpacities.get(src) ?? 0) > 0);

  return (
    <div className="video-bg-container">
      <div
        className="absolute inset-0 bg-stone-900"
        style={{ opacity: hasAnyVideo ? 0 : 1 }}
      />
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
