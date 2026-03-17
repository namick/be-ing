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
  test("renders all chapters as buttons", () => {
    render(
      <ChapterNav chapters={chapters} currentChapter="ch1" onSelect={vi.fn()} />
    );
    expect(screen.getByText("Chapter One")).toBeInTheDocument();
    expect(screen.getByText("Chapter Two")).toBeInTheDocument();
    expect(screen.getByText("Chapter Three")).toBeInTheDocument();
  });

  test("current chapter has active styling", () => {
    render(
      <ChapterNav chapters={chapters} currentChapter="ch1" onSelect={vi.fn()} />
    );
    const activeButton = screen.getByText("Chapter One");
    expect(activeButton.className).toContain("bg-stone-800");
    expect(activeButton.className).toContain("text-stone-50");
  });

  test("onSelect is called when clicking a chapter", () => {
    const onSelect = vi.fn();
    render(
      <ChapterNav chapters={chapters} currentChapter="ch1" onSelect={onSelect} />
    );
    fireEvent.click(screen.getByText("Chapter Two"));
    expect(onSelect).toHaveBeenCalledWith("ch2");
  });
});
