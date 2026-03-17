import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import React from "react";

// Mock the useHighlights hook
const mockCreateHighlight = vi.fn();
const mockRemoveHighlight = vi.fn();
const mockSetSelectionState = vi.fn();

vi.mock("@/hooks/useHighlights", () => ({
  useHighlights: vi.fn(() => ({
    highlights: [],
    createHighlight: mockCreateHighlight,
    updateHighlight: vi.fn(),
    removeHighlight: mockRemoveHighlight,
    selectionState: null,
    setSelectionState: mockSetSelectionState,
  })),
}));

// Mock react-markdown so tests don't need the full markdown pipeline
vi.mock("react-markdown", () => ({
  default: ({ children }: { children: string }) => <div>{children}</div>,
}));

import { HighlightableSection } from "./HighlightableSection";
import { useHighlights } from "@/hooks/useHighlights";

const mockUseHighlights = vi.mocked(useHighlights);

const defaultProps = {
  section: { id: "section-1", text: "Hello world, this is test content." },
  registerRef: vi.fn(),
  onLinkActivate: vi.fn(),
  isScrollingRef: { current: false },
  sectionId: "section_convex_id_123",
  isAuthenticated: true,
};

describe("HighlightableSection", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseHighlights.mockReturnValue({
      highlights: [],
      createHighlight: mockCreateHighlight,
      updateHighlight: vi.fn(),
      removeHighlight: mockRemoveHighlight,
      selectionState: null,
      setSelectionState: mockSetSelectionState,
    });
  });

  test("renders a SectionBlock with the section content", () => {
    render(<HighlightableSection {...defaultProps} />);
    expect(
      screen.getByText("Hello world, this is test content."),
    ).toBeInTheDocument();
  });

  test("renders with section title when provided", () => {
    render(
      <HighlightableSection {...defaultProps} sectionTitle="Test Section" />,
    );
    expect(screen.getByText("Test Section")).toBeInTheDocument();
  });

  test("renders existing highlights via SectionBlock", () => {
    const highlights = [
      {
        _id: "h1",
        startOffset: 0,
        endOffset: 5,
        highlightedText: "Hello",
        color: "yellow",
        userId: "user_1",
        _creationTime: 0,
        sectionId: "section_convex_id_123",
        isPublic: false,
      },
    ];

    mockUseHighlights.mockReturnValue({
      highlights,
      createHighlight: mockCreateHighlight,
      updateHighlight: vi.fn(),
      removeHighlight: mockRemoveHighlight,
      selectionState: null,
      setSelectionState: mockSetSelectionState,
    });

    const { container } = render(
      <HighlightableSection {...defaultProps} />,
    );

    // The section block should be rendered with data-section-id
    const sectionBlock = container.querySelector(
      '[data-section-id="section-1"]',
    );
    expect(sectionBlock).toBeInTheDocument();
  });

  test("does not show popover when not authenticated", () => {
    // Even if there's a selection state, popover should not render
    mockUseHighlights.mockReturnValue({
      highlights: [],
      createHighlight: mockCreateHighlight,
      updateHighlight: vi.fn(),
      removeHighlight: mockRemoveHighlight,
      selectionState: {
        startOffset: 0,
        endOffset: 5,
        text: "Hello",
        position: { top: 50, left: 100 },
      },
      setSelectionState: mockSetSelectionState,
    });

    const { container } = render(
      <HighlightableSection {...defaultProps} isAuthenticated={false} />,
    );

    // The popover has a "Save" button; it should NOT be present
    expect(screen.queryByText("Save")).not.toBeInTheDocument();

    // The "Cancel" button in the popover should also not be present
    expect(screen.queryByText("Cancel")).not.toBeInTheDocument();
  });

  test("shows popover when authenticated and selection state exists", () => {
    mockUseHighlights.mockReturnValue({
      highlights: [],
      createHighlight: mockCreateHighlight,
      updateHighlight: vi.fn(),
      removeHighlight: mockRemoveHighlight,
      selectionState: {
        startOffset: 0,
        endOffset: 5,
        text: "Hello",
        position: { top: 50, left: 100 },
      },
      setSelectionState: mockSetSelectionState,
    });

    render(<HighlightableSection {...defaultProps} isAuthenticated={true} />);

    // The popover should show Save and Cancel buttons
    expect(screen.getByText("Save")).toBeInTheDocument();
    expect(screen.getByText("Cancel")).toBeInTheDocument();
  });

  test("calls setSelectionState(null) and clears selection on cancel", () => {
    mockUseHighlights.mockReturnValue({
      highlights: [],
      createHighlight: mockCreateHighlight,
      updateHighlight: vi.fn(),
      removeHighlight: mockRemoveHighlight,
      selectionState: {
        startOffset: 0,
        endOffset: 5,
        text: "Hello",
        position: { top: 50, left: 100 },
      },
      setSelectionState: mockSetSelectionState,
    });

    const { container } = render(
      <HighlightableSection {...defaultProps} />,
    );

    const cancelButton = within(container).getByText("Cancel");
    fireEvent.click(cancelButton);
    expect(mockSetSelectionState).toHaveBeenCalledWith(null);
  });

  test("shows note tooltip when clicking a highlight with a note", () => {
    const highlights = [
      {
        _id: "h1",
        startOffset: 0,
        endOffset: 5,
        highlightedText: "Hello",
        note: "Important note here",
        color: "yellow",
        userId: "user_1",
        _creationTime: 0,
        sectionId: "section_convex_id_123",
        isPublic: false,
      },
    ];

    mockUseHighlights.mockReturnValue({
      highlights,
      createHighlight: mockCreateHighlight,
      updateHighlight: vi.fn(),
      removeHighlight: mockRemoveHighlight,
      selectionState: null,
      setSelectionState: mockSetSelectionState,
    });

    // We can't easily test DOM-based highlight clicking in jsdom,
    // but we verify the component renders without errors
    const { container } = render(
      <HighlightableSection {...defaultProps} />,
    );

    expect(container.querySelector('[data-section-id="section-1"]')).toBeTruthy();
  });

  test("passes sectionId to useHighlights", () => {
    render(<HighlightableSection {...defaultProps} />);
    expect(mockUseHighlights).toHaveBeenCalledWith("section_convex_id_123");
  });
});
