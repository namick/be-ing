import { renderHook, act } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { useDefinitionDismiss } from "./useDefinitionDismiss";

describe("useDefinitionDismiss", () => {
  function makeContainer(scrollTop: number = 0) {
    const el = document.createElement("div");
    Object.defineProperty(el, "scrollTop", {
      get: () => scrollTop,
      configurable: true,
    });
    return el;
  }

  it("initially activeId is null", () => {
    const ref = { current: makeContainer() };
    const { result } = renderHook(() => useDefinitionDismiss(ref, 500));
    expect(result.current.activeId).toBeNull();
  });

  it("activateDefinition sets activeId", () => {
    const ref = { current: makeContainer(100) };
    const { result } = renderHook(() => useDefinitionDismiss(ref, 500));

    act(() => {
      result.current.activateDefinition("def-1");
    });

    expect(result.current.activeId).toBe("def-1");
  });

  it("dismissDefinition clears activeId", () => {
    const ref = { current: makeContainer() };
    const { result } = renderHook(() => useDefinitionDismiss(ref, 500));

    act(() => {
      result.current.activateDefinition("def-1");
    });
    act(() => {
      result.current.dismissDefinition();
    });

    expect(result.current.activeId).toBeNull();
  });

  it("checkScrollDismiss does not dismiss within 1.5x containerHeight", () => {
    let scrollTop = 100;
    const el = document.createElement("div");
    Object.defineProperty(el, "scrollTop", {
      get: () => scrollTop,
      configurable: true,
    });
    const ref = { current: el };
    const containerHeight = 500;

    const { result } = renderHook(() =>
      useDefinitionDismiss(ref, containerHeight)
    );

    act(() => {
      result.current.activateDefinition("def-1");
    });

    // Scroll less than 1.5 * 500 = 750 from origin
    scrollTop = 800; // 800 - 100 = 700 < 750

    act(() => {
      result.current.checkScrollDismiss();
    });

    expect(result.current.activeId).toBe("def-1");
  });

  it("checkScrollDismiss dismisses when scrolled more than 1.5x containerHeight", () => {
    let scrollTop = 100;
    const el = document.createElement("div");
    Object.defineProperty(el, "scrollTop", {
      get: () => scrollTop,
      configurable: true,
    });
    const ref = { current: el };
    const containerHeight = 500;

    const { result } = renderHook(() =>
      useDefinitionDismiss(ref, containerHeight)
    );

    act(() => {
      result.current.activateDefinition("def-1");
    });

    // Scroll more than 1.5 * 500 = 750 from origin
    scrollTop = 900; // 900 - 100 = 800 > 750

    act(() => {
      result.current.checkScrollDismiss();
    });

    expect(result.current.activeId).toBeNull();
  });
});
