// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { Game, initialState } from "../src/game";
import { SAVE_KEY, encodeSave } from "../src/save";
import { BEACONS, ENEMIES, HEART, LOOKOUT, height } from "../src/world";

const gpu = vi.hoisted(() => ({ render: vi.fn(), size: vi.fn(), ratio: vi.fn() }));
vi.mock("three", async (actual) => ({
  ...(await actual<Record<string, unknown>>()),
  WebGLRenderer: class {
    domElement = document.createElement("canvas");
    shadowMap = {};
    setSize = gpu.size;
    setPixelRatio = gpu.ratio;
    render = gpu.render;
  },
}));

const id = (name: string) => document.getElementById(name)!;
const click = (name: string) => id(name).click();
const key = (code: string, type = "keydown", repeat = false, shiftKey = false) =>
  (document.activeElement ?? document.body).dispatchEvent(
    new KeyboardEvent(type, { code, repeat, shiftKey, bubbles: true, cancelable: true }),
  );

test("the valley continues a saved journey, completes the spire, and resets only after confirmation", async () => {
  document.body.innerHTML = '<div id="app"></div>';
  const save = {
    ...initialState(), x: HEART.x, z: HEART.z, y: height(HEART.x, HEART.z),
    health: 3, collected: [0, 1, 2, 3, 4, 11], shards: 1,
    beacons: [true, true, true], dials: [0, 1, 2], defeated: [0, 1, 2],
  };
  localStorage.setItem(SAVE_KEY, encodeSave(save));
  const gl = vi.fn();
  const ctx = new Proxy({}, { get: () => gl, set: () => true });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => ctx as never);
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  const update = vi.spyOn(Game.prototype, "update");
  let frame: FrameRequestCallback | undefined;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { frame = callback; return 1; });
  const audio = vi.fn();
  const node = () => ({
    gain: { value: 0, setTargetAtTime: audio, setValueAtTime: audio, exponentialRampToValueAtTime: audio },
    frequency: { value: 0 },
    connect: node, start: audio, stop: audio,
  });
  vi.stubGlobal("AudioContext", class {
    currentTime = 1;
    sampleRate = 100;
    destination = {};
    resume = async () => {};
    createBuffer = () => ({ getChannelData: () => new Float32Array(400) });
    createBufferSource = node;
    createBiquadFilter = node;
    createGain = node;
    createOscillator = node;
  });

  try {
    // @ts-expect-error The application entry script exports nothing.
    await import("../src/main");
    let now = performance.now() + 10;
    const advance = () => frame!((now += 50));
    const canvas = id("world").querySelector("canvas")!;
    canvas.setPointerCapture = vi.fn();
    const pointer = (target: HTMLElement, type: string, x: number, pointerId = 1) => {
      const event = new MouseEvent(type, { clientX: x, clientY: x, bubbles: true, cancelable: true });
      Object.defineProperty(event, "pointerId", { value: pointerId });
      target.dispatchEvent(event);
    };
    expect(id("begin").textContent).toContain("Continue journey");
    key("Escape");
    click("menu");
    document.querySelector<HTMLButtonElement>('[data-action="attack"]')!.click();
    expect(id("overlay").classList.contains("hidden")).toBe(false);
    pointer(canvas, "pointerdown", 0);
    expect(canvas.setPointerCapture).not.toHaveBeenCalled();
    click("begin");
    advance();
    expect(id("quest-title").textContent).toBe("The Heartspire");
    expect(id("quest-detail").textContent).toContain("All currents restored");
    expect(id("prompt").textContent).toContain("Reunite the currents");
    click("quest-toggle"); expect(id("quest-toggle").getAttribute("aria-expanded")).toBe("true");
    click("quest-toggle"); expect(id("quest-toggle").getAttribute("aria-expanded")).toBe("false");
    document.querySelector<HTMLButtonElement>('[data-objective="4"]')!.click();
    advance();
    expect(id("quest-detail").textContent).toContain("Summit shard found");
    document.querySelector<HTMLButtonElement>('[data-objective="0"]')!.click();
    advance();
    expect(id("quest-detail").textContent).toContain("Current restored");

    pointer(canvas, "pointerdown", 0);
    pointer(canvas, "pointermove", 60, 2);
    pointer(canvas, "pointermove", 60);
    pointer(canvas, "lostpointercapture", 60);
    expect(canvas.setPointerCapture).toHaveBeenCalledWith(1);
    click("sound");
    expect(id("sound").getAttribute("aria-label")).toBe("Disable sound");
    key("KeyR");
    advance();
    expect(id("hearts").textContent).toBe("♥♥♥♥♥");
    expect(audio).toHaveBeenCalled();
    key("KeyE");
    advance();
    expect(id("panel").textContent).toContain("The valeawakens");
    expect(JSON.parse(localStorage.getItem(SAVE_KEY)!).state.completed).toBe(true);
    expect(gpu.render).toHaveBeenCalled();
    document.querySelector<HTMLButtonElement>('[data-objective="3"]')!.click();
    advance();expect(id("quest-detail").textContent).toContain("The wind has found its home");
    click("continue");
    click("sound");
    expect(id("sound").getAttribute("aria-label")).toBe("Enable sound");
    key("Escape");
    expect(id("panel").textContent).toContain("WAYFARER'S FIELD GUIDE");
    key("Tab");
    expect(document.activeElement?.id).toBe("new");
    key("Tab");
    expect(document.activeElement?.id).toBe("resume");
    key("Tab", "keydown", false, true);
    expect(document.activeElement?.id).toBe("new");
    click("new"); click("cancel");
    expect(JSON.parse(localStorage.getItem(SAVE_KEY)!).state.completed).toBe(true);
    click("new"); click("reset");
    advance();
    expect(id("quest-title").textContent).toBe("Meadow Offering");
    expect(JSON.parse(localStorage.getItem(SAVE_KEY)!).state.completed).toBe(false);

    const instance = update.mock.instances[0];
    function moveTo(point: {x:number;z:number}) {
      Object.assign(instance.state, {...point, y:height(point.x, point.z),vy:0});
      instance.gliding = false;
    }
    const setObjective=(n:number)=>document.querySelector<HTMLButtonElement>('[data-objective="'+n+'"]')!.click();
    setObjective(4);advance();
    expect(id("quest-detail").textContent).toContain("Climb the vertical wall");
    setObjective(3);advance();
    expect(id("quest-detail").textContent).toContain("Restore all three currents");
    setObjective(2);advance();
    expect(id("quest-detail").textContent).toContain("Quiet the three stone sentinels");
    moveTo(BEACONS[0]);
    expect(instance.state.beacons[0]).toBe(false);
    Object.assign(instance.state,{collected:[0,1,2,3,4],shards:5});
    key("KeyE");advance();
    expect(id("quest-title").textContent).toBe("Wind Observatory");
    Object.assign(instance.state,{beacons:[true,true,false],dials:[0,1,2],defeated:[0,1,2]});
    moveTo(BEACONS[2]);
    key("KeyE");advance();
    expect(id("quest-title").textContent).toBe("The Heartspire");

    moveTo({x:LOOKOUT.x,z:LOOKOUT.z+LOOKOUT.radius+1});
    instance.update(.18,{x:0,z:-1,sprint:false});advance();
    expect(id("motion").textContent).toContain("CLIMBING");
    key("KeyC");
    expect(instance.climbing).toBeNull();
    moveTo({x:ENEMIES[0].x,z:ENEMIES[0].z+1});
    instance.state.defeated = [];instance.enemies[0].health=3;
    instance.update(.1,{x:0,z:0,sprint:false});advance();
    expect(instance.enemies[0].phase).toBe("warning");
    instance.damage(1);advance();
    expect(id("hearts").textContent).toBe("♥♥♥♥♡");
    instance.recover();
    moveTo({x:0,z:72});

    const beforeAutosave = localStorage.getItem(SAVE_KEY);
    now += 2050;
    advance();
    expect(localStorage.getItem(SAVE_KEY)).not.toBe(beforeAutosave);
    window.dispatchEvent(new Event("resize"));
    expect(gpu.size).toHaveBeenCalled();
    key("ArrowRight"); key("ArrowUp"); key("ShiftRight");
    advance();
    expect(update.mock.calls.at(-1)![1].sprint).toBe(true);
    key("ArrowUp", "keyup"); key("ArrowRight", "keyup"); key("ShiftRight", "keyup");
    const touch = document.querySelector<HTMLElement>('[data-hold="KeyA"]')! as HTMLElement & { setPointerCapture: ReturnType<typeof vi.fn> };
    touch.setPointerCapture = vi.fn();
    pointer(touch, "pointerdown", 0);
    expect(touch.classList.contains("held")).toBe(true);
    pointer(touch, "pointercancel", 0);
    expect(touch.classList.contains("held")).toBe(false);
    key("Space");
    advance();
    expect(id("motion").textContent).toContain("AIRBORNE");
    key("Space", "keyup"); key("Space");
    advance();
    expect(id("motion").textContent).toContain("GLIDING");
    key("KeyF", "keydown", true);
    key("KeyC");
    document.querySelector<HTMLButtonElement>('[data-action="attack"]')!.click();
    click("menu");
    key("KeyE");
    expect(id("overlay").classList.contains("hidden")).toBe(false);
    key("Escape");
    expect(id("overlay").classList.contains("hidden")).toBe(true);
    window.dispatchEvent(new Event("blur"));
    expect(id("overlay").classList.contains("hidden")).toBe(false);
    click("resume");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("Full", "QuotaExceededError"); });
    hidden.mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    advance();
    expect(id("save-status").textContent).toContain("Storage unavailable");
    expect(id("overlay").classList.contains("hidden")).toBe(false);
  } finally {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  }
});
