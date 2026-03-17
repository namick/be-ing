"use client";

import React from "react";

export function VideoBackground({
  videoOpacities,
  title,
  description,
}: {
  videoOpacities: Map<string, number>;
  title: string;
  description: string;
}) {
  const entries = [...videoOpacities.entries()].filter(([, o]) => o > 0);
  const hasAnyVideo = entries.length > 0;

  return (
    <div className="video-bg-container">
      <div
        className="absolute inset-0 bg-stone-900"
        style={{ opacity: hasAnyVideo ? 0 : 1 }}
      />
      {entries.map(([src, opacity]) => (
        <video
          key={src}
          src={src}
          autoPlay
          loop
          muted
          playsInline
          className="video-bg"
          style={{ opacity }}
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
