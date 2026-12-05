// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { SAVE_KEY } from "../src/save";

vi.mock("three", async (actual) => ({
  ...(await actual<Record<string, unknown>>()),
  WebGLRenderer: class {
    constructor() { throw new Error("Context unavailable"); }
  },
}));

test("a missing WebGL context shows recovery guidance without overwriting a saved journey", async () => {
  document.body.innerHTML = '<div id="app"></div>';
  localStorage.setItem(SAVE_KEY, "saved-data");
  const frame = vi.fn();
  vi.stubGlobal("requestAnimationFrame", frame);
  try {
    // @ts-expect-error The application entry script exports nothing.
    await expect(import("../src/main")).rejects.toThrow("WebGL unavailable");
    expect(document.getElementById("panel")?.textContent).toContain("Enable hardware acceleration");
    expect(localStorage.getItem(SAVE_KEY)).toBe("saved-data");
    expect(frame).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
