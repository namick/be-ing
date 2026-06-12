import { describe, test, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import React from "react";
import { SideContent } from "./SideContent";
import type { ContentItem } from "@/types/content";

afterEach(cleanup);

describe("SideContent", () => {
  const baseItem: ContentItem = {
    type: "text",
    title: "Test Title",
    description: "Test description text",
    inContext: "Context information here",
  };

  test("renders title and description", () => {
    render(<SideContent item={baseItem} activeId="test" />);
    expect(screen.getByText("Test Title")).toBeInTheDocument();
    expect(screen.getByText("Test description text")).toBeInTheDocument();
  });

  test("renders inContext as a set-off italic gloss line when present", () => {
    render(<SideContent item={baseItem} activeId="test" />);
    expect(screen.getByText("Gloss")).toBeInTheDocument();
    const inContext = screen.getByText("Context information here");
    expect(inContext).toBeInTheDocument();
    expect(inContext.className).toContain("italic");
  });

  test("context view shows only inContext", () => {
    render(<SideContent item={baseItem} activeId="test" view="context" />);
    expect(screen.getByText("Context information here")).toBeInTheDocument();
    expect(screen.queryByText("Test description text")).not.toBeInTheDocument();
  });

  test("definition view shows only description", () => {
    render(<SideContent item={baseItem} activeId="test" view="definition" />);
    expect(screen.getByText("Test description text")).toBeInTheDocument();
    expect(
      screen.queryByText("Context information here")
    ).not.toBeInTheDocument();
  });
});
