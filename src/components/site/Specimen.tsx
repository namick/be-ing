"use client";

import { useState } from "react";

type GlossEntry = {
  term: string;
  definition: string;
  inContext: string;
};

type PassageSegment = string | { term: string };

type PassageLine = {
  numeral: string;
  segments: PassageSegment[];
};

/* Spinoza, Ethics, Part I, Definitions III–V (Elwes translation, public domain). */
const GLOSSES: Record<string, GlossEntry> = {
  substance: {
    term: "Substance",
    definition:
      "That which exists on its own and is understood through itself alone — needing nothing else in order to be, or to be conceived.",
    inContext:
      "Spinoza will argue there is exactly one substance: God, or Nature.",
  },
  attribute: {
    term: "Attribute",
    definition:
      "A way the intellect grasps the essence of substance. Thought and extension are the two attributes we know.",
    inContext:
      "One substance, perceived under many aspects — not many substances.",
  },
  mode: {
    term: "Mode",
    definition:
      "A particular thing — a body, a mind, a wave on the sea — that exists only as a modification of substance, never on its own.",
    inContext: "You, reading this sentence, are a mode.",
  },
  conceived: {
    term: "Conceived through itself",
    definition:
      "Understandable without reference to anything else — its definition presupposes no other thing.",
    inContext:
      "For Spinoza, what a thing is and how it must be understood are the same question.",
  },
};

const PASSAGE: PassageLine[] = [
  {
    numeral: "III.",
    segments: [
      "By ",
      { term: "substance" },
      ", I mean that which is in itself, and is ",
      { term: "conceived" },
      ": in other words, that of which a conception can be formed independently of any other conception.",
    ],
  },
  {
    numeral: "IV.",
    segments: [
      "By ",
      { term: "attribute" },
      ", I mean that which the intellect perceives as constituting the essence of substance.",
    ],
  },
  {
    numeral: "V.",
    segments: [
      "By ",
      { term: "mode" },
      ", I mean the modifications of substance, or that which exists in, and is conceived through, something other than itself.",
    ],
  },
];

const TERM_LABELS: Record<string, string> = {
  substance: "substance",
  attribute: "attribute",
  mode: "mode",
  conceived: "conceived through itself",
};

export function Specimen() {
  const [active, setActive] = useState("substance");
  const gloss = GLOSSES[active];
  let termIndex = 0;

  return (
    <figure className="overflow-hidden rounded-md border border-line bg-sheet shadow-[0_2px_24px_rgba(32,34,43,0.05)]">
      {/* Apparatus header */}
      <figcaption className="flex items-baseline justify-between gap-4 border-b border-line px-6 py-3 sm:px-8">
        <span className="font-mono text-[0.625rem] uppercase tracking-[0.16em] text-ink-muted">
          Specimen · Spinoza — <span className="italic">Ethics</span>, Part I
        </span>
        <span className="font-mono text-[0.625rem] uppercase tracking-[0.16em] text-rubric">
          Glossed
        </span>
      </figcaption>

      <div className="grid lg:grid-cols-[1fr_18rem]">
        {/* Passage */}
        <div className="px-6 py-8 sm:px-8">
          <div className="space-y-5">
            {PASSAGE.map((line) => (
              <p
                key={line.numeral}
                className="grid grid-cols-[2.5rem_1fr] gap-2 text-[1.0625rem] leading-[1.8] text-ink"
              >
                <span className="pt-1 font-mono text-xs text-rubric">
                  {line.numeral}
                </span>
                <span>
                  {line.segments.map((seg, i) => {
                    if (typeof seg === "string") return seg;
                    const key = seg.term;
                    const idx = termIndex++;
                    return (
                      <button
                        key={i}
                        type="button"
                        className="gloss-term"
                        data-active={active === key}
                        data-rubricate=""
                        style={{ "--rubricate-i": idx } as React.CSSProperties}
                        aria-pressed={active === key}
                        onClick={() => setActive(key)}
                        onMouseEnter={() => setActive(key)}
                      >
                        {TERM_LABELS[key]}
                      </button>
                    );
                  })}
                </span>
              </p>
            ))}
          </div>
          <p className="mt-8 pl-[2.5rem] font-mono text-[0.625rem] uppercase tracking-[0.14em] text-ink-faint">
            Tap a marked term — the gloss follows you through the whole book.
          </p>
        </div>

        {/* Margin gloss — what the reader's context pane does */}
        <aside
          className="border-t border-line bg-night px-6 py-8 text-paper lg:border-l lg:border-t-0 sm:px-8"
          aria-live="polite"
        >
          <p className="font-mono text-[0.625rem] uppercase tracking-[0.16em] text-paper/40">
            <span className="text-rubric-bright">※</span> Gloss
          </p>
          <h3 className="mt-4 font-serif text-2xl font-medium tracking-tight">
            {gloss.term}
          </h3>
          <p className="mt-3 text-sm leading-relaxed text-paper/75">
            {gloss.definition}
          </p>
          <p className="mt-4 border-t border-paper/10 pt-4 text-sm italic leading-relaxed text-paper/55">
            {gloss.inContext}
          </p>
        </aside>
      </div>
    </figure>
  );
}
