import { describe, test, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import React from "react";
import { SectionBlock } from "./SectionBlock";
import type { Section } from "@/lib/markdown";

afterEach(cleanup);

describe("SectionBlock", () => {
  const defaultProps = {
    registerRef: vi.fn(),
    onLinkActivate: vi.fn(),
    isScrollingRef: { current: false },
  };

  test("renders markdown content", () => {
    const section: Section = { id: "s1", text: "Hello **world**" };
    render(<SectionBlock section={section} {...defaultProps} />);
    expect(screen.getByText("world")).toBeInTheDocument();
  });

  test("renders section title when provided", () => {
    const section: Section = { id: "s1", text: "Some text" };
    render(
      <SectionBlock
        section={section}
        sectionTitle="My Title"
        {...defaultProps}
      />
    );
    expect(screen.getByText("My Title")).toBeInTheDocument();
    expect(screen.getByText("My Title").tagName).toBe("H3");
  });

  test("definition links have data-proximity attribute", () => {
    const section: Section = {
      id: "s1",
      text: "Click [here](#def-test) for info",
    };
    render(<SectionBlock section={section} {...defaultProps} />);
    const link = screen.getByText("here");
    expect(link).toHaveAttribute("data-proximity");
  });

  test("onLinkActivate is called on click", () => {
    const onLinkActivate = vi.fn();
    const section: Section = {
      id: "s1",
      text: "Click [here](#def-test) for info",
    };
    render(
      <SectionBlock
        section={section}
        {...defaultProps}
        onLinkActivate={onLinkActivate}
      />
    );
    const link = screen.getByText("here");
    fireEvent.click(link);
    expect(onLinkActivate).toHaveBeenCalledWith("def-test");
  });
});
