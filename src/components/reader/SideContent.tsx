"use client";

import React from "react";
import type { ContentItem } from "@/types/content";

function toTitleCase(str: string): string {
  const minorWords = new Set([
    "a", "an", "the", "and", "but", "or", "nor", "for", "yet", "so",
    "in", "on", "at", "to", "by", "of", "up", "as", "is", "if",
  ]);
  return str
    .split(" ")
    .map((word, i) => {
      if (i === 0 || !minorWords.has(word.toLowerCase())) {
        return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
      }
      return word.toLowerCase();
    })
    .join(" ");
}

export function SideContent({
  item,
  activeId,
  dark,
  view,
}: {
  item: ContentItem;
  activeId: string;
  dark?: boolean;
  view?: "context" | "definition";
}) {
  return (
    <div
      key={`${activeId}-${view}`}
      className={`max-w-md w-full animate-fade-in text-left ${dark ? "text-paper drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]" : "text-ink"}`}
    >
      <p
        className={`font-mono text-[0.625rem] uppercase tracking-[0.16em] ${dark ? "text-paper/40" : "text-ink-faint"}`}
      >
        <span className={dark ? "text-rubric-bright" : "text-rubric"}>
          &#8251;
        </span>{" "}
        Gloss
      </p>
      {item.type === "image" && item.src && (
        <img
          src={item.src}
          alt={item.title}
          className={`w-48 h-48 md:w-64 md:h-64 object-cover rounded-full shadow-2xl mt-6 ring-1 ${dark ? "ring-paper/20" : "ring-line"}`}
        />
      )}
      <h2
        className={`mt-4 font-serif text-2xl md:text-3xl font-medium tracking-tight ${dark ? "text-paper" : "text-ink"}`}
      >
        {toTitleCase(item.title)}
      </h2>
      {view === "context" && item.inContext ? (
        <p
          className={`mt-3 text-base md:text-lg leading-relaxed italic ${dark ? "text-paper/55" : "text-ink-muted"}`}
        >
          {item.inContext}
        </p>
      ) : view === "definition" ? (
        <p
          className={`mt-3 text-base md:text-lg leading-relaxed ${dark ? "text-paper/75" : "text-ink-muted"}`}
        >
          {item.description}
        </p>
      ) : (
        <>
          <p
            className={`mt-3 text-base md:text-lg leading-relaxed ${dark ? "text-paper/75" : "text-ink-muted"}`}
          >
            {item.description}
          </p>
          {item.inContext && (
            <p
              className={`mt-4 border-t pt-4 text-base md:text-lg italic leading-relaxed ${dark ? "border-paper/10 text-paper/55" : "border-line text-ink-muted"}`}
            >
              {item.inContext}
            </p>
          )}
        </>
      )}
    </div>
  );
}
