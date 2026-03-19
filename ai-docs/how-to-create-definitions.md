# How to Create Definitions

> **Note:** This document was carried over from the original prototype application. The specific file structures and code references (e.g., `content-manifest.ts`, `frontend.tsx`) are from that prototype and may not match the current codebase. However, the philosophy, linking strategy, and definition-writing approach described here produced excellent results and should guide how we create definitions going forward.

## Purpose

This project presents dense philosophical text in a two-pane reading experience. The left pane contains the text; the right pane shows contextual definitions when the reader scrolls to a section or clicks a linked word.

The goal is to make advanced philosophical writing accessible to someone without a philosophy background. Every technical term is linked — not just the first time it appears, but **every time** — because a reader should never have to remember a definition from earlier. Each occurrence gets its own unique contextual explanation so the reader can understand what the word means *right here, in this specific sentence*.

Over time, encountering the same term defined in multiple contexts builds a deep, intuitive understanding of the word — the way one learns vocabulary naturally, through repeated exposure in different settings.

## What Gets Linked

Link every word that meets this threshold: **would an 8th grader understand this word in its philosophical sense?**

This includes:
- Words with a specific philosophical meaning different from common usage (e.g., "gratuitous" means "without justification" in philosophy, not "excessive")
- Technical vocabulary from philosophy, theology, or metaphysics (e.g., "ontological," "contingency," "essence")
- Foreign phrases (e.g., "ad infinitum," "annicha")
- Names of philosophers or thinkers referenced in the text
- Words that are simply advanced vocabulary, even if not exclusively philosophical (e.g., "surfeit," "evanescent," "phantasmagoric")

Do **not** link common words even if they have philosophical uses, unless the text is using them in a clearly technical way. Words like "reality," "truth," "experience," and "mystery" are generally clear enough in context.

## The Two Files

### 1. The Markdown Chapter File (e.g., `chapter-three-1.md`)

This contains the text with section markers and inline links.

**Section markers** use HTML comments to divide the text into named sections:

```markdown
<!-- section: wonder-intro -->
The beginning of all philosophy...

<!-- section: childhood-wonder -->
It may be that when we are small children...
```

**Inline links** use standard markdown link syntax pointing to definition IDs:

```markdown
...the world's absolute [contingency](#def-contingency).
```

### 2. The Content Manifest (`src/content-manifest.ts`)

This maps every definition ID to its content. Each entry has:

```typescript
"def-contingency": {
  type: "text",
  title: "Contingency",
  description: "The quality of not being necessary...",  // philosophical definition
  inContext: "Hart says the experience of wonder...",     // what it means RIGHT HERE
},
```

- **`type`**: Usually `"text"`. Can also be `"image"` or `"video"` if the definition has media.
- **`title`**: The word or phrase being defined, capitalized.
- **`description`**: The general philosophical definition. This should be self-contained — a reader seeing only this entry should understand the term. Write it as if explaining to a smart person who has never studied philosophy.
- **`inContext`**: What the word means in this specific sentence. Start with "Hart says..." or "Hart means..." and restate the sentence using simpler language. This field is what makes repeated definitions valuable — the same word explained differently each time it appears.
- **`src`**: Optional. URL for an image or video if applicable.

## Handling Repeated Terms

This is the most important part. **Every occurrence of a technical term gets its own link and its own definition entry.**

### Why

A learner reading this text should be able to click any linked word at any point and get a full, self-contained explanation. They should never have to scroll backward to find where a word was first defined. Each encounter with the word is a fresh learning opportunity.

The `description` (philosophical definition) stays the same or very similar across occurrences. The `inContext` (contextual explanation) is always unique because the word appears in a different sentence with a different meaning emphasis.

### ID Naming Convention

- First occurrence: `def-word` (e.g., `def-ontological`)
- Subsequent occurrences: `def-word-N` (e.g., `def-ontological-2`, `def-ontological-3`)
- Compound philosophical phrases get their own IDs: `def-ontological-poverty`, `def-ontological-indigence`
- Grammatical variants get distinct IDs: `def-contingency` (noun), `def-contingent-1` (adjective)

### Example: "ontological" appears 6 times

1. `def-ontological` — "ontological surprise" in the letting-go section. inContext explains it as surprise about the fact that anything exists at all.
2. `def-ontological-2` — "it is an ontological mystery" in the contingency section. inContext explains the distinction between ontological and aetiological mystery.
3. `def-ontological-3` — "ontological pedigrees" in the Taylor's sphere section. inContext explains it as the existential credentials or right-to-exist of ordinary things.
4. `def-ontological-4` — "ontological fortuity" in the impermanence section. inContext explains it as the accidental quality of existence at the deepest level.
5. `def-ontological-poverty` — linked as a compound phrase. inContext explains what it means for physical things to be "poor" in being.
6. `def-ontological-indigence` — linked as a compound phrase. inContext explains existential neediness and dependence.

Each has the same core definition ("relating to the nature of being and existence") but a completely different contextual explanation.

## Step-by-Step Process

### Adding definitions to a new chapter

1. **Read the full text** and identify every word that meets the linking threshold.
2. **Insert section markers** (`<!-- section: id -->`) at natural thematic breaks in the text. Use descriptive, stable IDs (not numbers).
3. **Add inline links** for every technical term: `[word](#def-id)`. For repeated terms, use `def-word-N` for the 2nd, 3rd, etc. occurrence.
4. **Write manifest entries** for each definition ID:
   - Write the `description` (general philosophical definition) first.
   - Then write the `inContext` (restate the specific sentence in plain language).
5. **Add section entries** to the manifest for each `<!-- section: id -->` marker. These show ambient content (title + description) when the reader scrolls to that section.

### Adding a definition to existing text

1. Find the word in the markdown file.
2. Wrap it in a link: `[word](#def-new-id)`.
3. Add a corresponding entry in `src/content-manifest.ts` under the chapter's `content` object.
4. If the word already has definitions elsewhere, increment the number suffix and write a new `inContext` specific to this occurrence.

### Writing good `inContext` explanations

- Start with "Hart says..." or "Hart means..." to ground it in the text.
- Restate the sentence the word appears in, but using simpler language.
- Explain what the word contributes to the meaning of that specific sentence.
- Don't just repeat the general definition — show how the word is being *applied* here.
- Keep it to 2-3 sentences. Be clear, not exhaustive.

**Good example:**
> Hart says we exist only because an enormous number of conditions continue to permit our existence — we live at the mercy of countless enabling factors (gravity, air, biology, time) and would instantly cease to be if any of them were withdrawn.

**Bad example (too generic):**
> Sufferance means patient endurance. Hart uses it to describe our existence.

## Section Content vs. Definition Content

The manifest contains two kinds of entries:

1. **Section entries** (e.g., `"wonder-intro"`, `"childhood-wonder"`) — triggered when the reader scrolls to that section. These provide ambient context: a title and a brief description of the section's theme. They can also include images or videos.

2. **Definition entries** (e.g., `"def-plato"`, `"def-ontological"`) — triggered when the reader clicks a linked word. These provide the philosophical definition and contextual explanation.

Section IDs match the `<!-- section: id -->` markers in the markdown. Definition IDs match the `(#def-id)` links in the markdown. Both live in the same `content` object in the manifest.

## File Structure Reference

```
chapter-three-0.md          # Chapter text with section markers and inline links
chapter-three-1.md          # Chapter text with section markers and inline links
src/content-manifest.ts     # All definitions and section content, organized by chapter
src/frontend.tsx            # React app that parses sections and renders the two-pane layout
```
