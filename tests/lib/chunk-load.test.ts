/**
 * @jest-environment jsdom
 */
import {
  isChunkLoadError,
  reloadOnceForStaleChunk,
} from "@/lib/errors/chunk-load";

const missingModule = new TypeError(
  `can't access property "call", e[c] is undefined`,
);

describe("isChunkLoadError", () => {
  it.each([
    missingModule,
    new TypeError("Cannot read properties of undefined (reading 'call')"),
    new TypeError("undefined is not an object (evaluating 'e[c].call')"),
    new Error("Loading chunk 8513 failed."),
    new Error("Loading CSS chunk 12 failed."),
    Object.assign(new Error("x"), { name: "ChunkLoadError" }),
  ])("matches %s", (error) => {
    expect(isChunkLoadError(error)).toBe(true);
  });

  it.each([
    new TypeError("Load failed"),
    new TypeError("Cannot read properties of undefined (reading 'map')"),
    new TypeError(`can't access property "call", handler is undefined`),
  ])("ignores %s", (error) => {
    expect(isChunkLoadError(error)).toBe(false);
  });
});

describe("reloadOnceForStaleChunk", () => {
  const reload = jest.fn();

  beforeEach(() => {
    sessionStorage.clear();
    reload.mockClear();
    jest.useFakeTimers();
  });

  afterEach(() => jest.useRealTimers());

  it("reloads once, then leaves a repeat on screen", () => {
    expect(reloadOnceForStaleChunk(missingModule, reload)).toBe(true);
    expect(reloadOnceForStaleChunk(missingModule, reload)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("reloads again for a later deploy", () => {
    reloadOnceForStaleChunk(missingModule, reload);
    jest.advanceTimersByTime(60_001);

    expect(reloadOnceForStaleChunk(missingModule, reload)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("does not reload for other errors", () => {
    expect(reloadOnceForStaleChunk(new Error("boom"), reload)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});
