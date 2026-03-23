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
      className={`max-w-md w-full animate-fade-in flex flex-col items-center text-center ${dark ? "text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]" : ""}`}
    >
      {item.type === "image" && item.src && (
        <img
          src={item.src}
          alt={item.title}
          className="w-48 h-48 md:w-64 md:h-64 object-cover rounded-full shadow-2xl mb-6 md:mb-10 ring-4 ring-stone-100"
        />
      )}
      <h2
        className={`text-2xl md:text-4xl font-bold mb-3 md:mb-6 tracking-tight ${dark ? "text-white" : "text-stone-900"}`}
      >
        {toTitleCase(item.title)}
      </h2>
      {view === "context" && item.inContext ? (
        <p
          className={`text-base md:text-lg leading-relaxed italic ${dark ? "text-stone-100" : "text-stone-700"}`}
        >
          {item.inContext}
        </p>
      ) : view === "definition" ? (
        <p
          className={`text-base md:text-xl leading-relaxed ${dark ? "text-stone-200" : "text-stone-600"}`}
        >
          {item.description}
        </p>
      ) : (
        <>
          <p
            className={`text-base md:text-xl leading-relaxed ${dark ? "text-stone-200" : "text-stone-600"}`}
          >
            {item.description}
          </p>
          {item.inContext && (
            <div
              className={`mt-4 pt-4 md:mt-8 md:pt-8 w-full ${dark ? "border-t border-white/20" : "border-t border-stone-200"}`}
            >
              <p
                className={`text-xs md:text-sm font-sans uppercase tracking-widest mb-2 md:mb-3 ${dark ? "text-stone-300" : "text-stone-500"}`}
              >
                In this context
              </p>
              <p
                className={`text-base md:text-lg leading-relaxed italic ${dark ? "text-stone-100" : "text-stone-700"}`}
              >
                {item.inContext}
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
