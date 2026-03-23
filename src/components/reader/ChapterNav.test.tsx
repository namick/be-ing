import { describe, test, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import React from "react";
import { ChapterNav } from "./ChapterNav";

afterEach(cleanup);

const chapters = [
  { key: "ch1", title: "Chapter One", hasContent: true },
  { key: "ch2", title: "Chapter Two", hasContent: true },
  { key: "ch3", title: "Chapter Three", hasContent: false },
];

describe("ChapterNav", () => {
  test("shows current chapter title", () => {
    render(
      <ChapterNav chapters={chapters} currentChapter="ch2" onSelect={vi.fn()} />
    );
    expect(screen.getByText("Chapter Two")).toBeInTheDocument();
  });

  test("prev/next buttons navigate chapters", () => {
    const onSelect = vi.fn();
    render(
      <ChapterNav chapters={chapters} currentChapter="ch2" onSelect={onSelect} />
    );
    fireEvent.click(screen.getByLabelText("Previous chapter"));
    expect(onSelect).toHaveBeenCalledWith("ch1");

    onSelect.mockClear();
    fireEvent.click(screen.getByLabelText("Next chapter"));
    expect(onSelect).toHaveBeenCalledWith("ch3");
  });

  test("prev button disabled on first chapter", () => {
    render(
      <ChapterNav chapters={chapters} currentChapter="ch1" onSelect={vi.fn()} />
    );
    expect(screen.getByLabelText("Previous chapter")).toBeDisabled();
  });

  test("expanding shows all chapters and clicking one calls onSelect", () => {
    const onSelect = vi.fn();
    render(
      <ChapterNav chapters={chapters} currentChapter="ch1" onSelect={onSelect} />
    );
    // Click current chapter button to expand
    fireEvent.click(screen.getByText("Chapter One"));
    // All chapters visible in expanded list
    expect(screen.getByText("Chapter Two")).toBeInTheDocument();
    expect(screen.getByText("Chapter Three")).toBeInTheDocument();
    // Click a chapter
    fireEvent.click(screen.getByText("Chapter Two"));
    expect(onSelect).toHaveBeenCalledWith("ch2");
  });
});
