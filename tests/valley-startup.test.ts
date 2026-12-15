// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { initialState } from "../src/game";
import { SAVE_KEY, encodeSave } from "../src/save";

vi.mock("../src/scene", () => ({
  WorldView: class {
    renderer = { domElement: document.createElement("canvas") };
    yaw = 0;
    render() {}
    turn() {}
  },
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

function setup() {
  vi.resetModules();
  document.body.innerHTML = '<div id="app"></div>';
  vi.stubGlobal("requestAnimationFrame", vi.fn());
}

test("an inaccessible save does not prevent beginning a new journey", async () => {
  setup();
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new DOMException("Storage disabled", "SecurityError");
  });
  // @ts-expect-error The application entry script exports nothing.
  await import("../src/main");
  const begin = document.getElementById("begin")!;
  expect(begin.textContent).toContain("Enter the valley");
  begin.click();
  expect(document.getElementById("overlay")?.classList.contains("hidden")).toBe(true);
});

test("a finished save welcomes the returning player without replaying the ending", async () => {
  setup();
  localStorage.setItem(SAVE_KEY, encodeSave({
    ...initialState(), completed: true, collected: [0, 1, 2, 3, 4],
    beacons: [true, true, true], defeated: [0, 1, 2], dials: [0, 1, 2],
  }));
  const ctx = new Proxy({}, { get: () => vi.fn(), set: () => true });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => ctx as never);
  const frame = vi.fn();
  vi.stubGlobal("requestAnimationFrame", frame);
  // @ts-expect-error The application entry script exports nothing.
  await import("../src/main");
  const begin = document.getElementById("begin")!;
  expect(begin.textContent).toContain("Continue journey");
  begin.click();
  frame.mock.calls[0][0](performance.now() + 20);
  expect(document.getElementById("message")?.textContent).toContain("Welcome back");
  expect(document.getElementById("overlay")?.classList.contains("hidden")).toBe(true);
  expect(document.getElementById("continue")).toBeNull();
});
