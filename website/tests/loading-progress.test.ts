import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LoadingProgressController, startLoadingProgress } from "../src/lib/loading-progress";

function setup() {
  const driver = { start: vi.fn(), finish: vi.fn() };
  return { driver, progress: new LoadingProgressController(driver) };
}

describe("shared loading progress", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
  });
  afterEach(() => { vi.useRealTimers(); });

  it("does not show the bar for fast work or repeated cleanup", () => {
    const { driver, progress } = setup();
    const release = progress.start();
    vi.advanceTimersByTime(119);
    release();
    release();
    vi.runAllTimers();
    expect(driver.start).not.toHaveBeenCalled();
    expect(driver.finish).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("shows every immediate task even when cached work finishes in the same tick", () => {
    const { driver, progress } = setup();
    for (let attempt = 1; attempt <= 5; attempt++) {
      const release = progress.start({ immediate: true });
      expect(driver.start).toHaveBeenCalledTimes(attempt);
      release();
      release();
      vi.advanceTimersByTime(199);
      expect(driver.finish).toHaveBeenCalledTimes(attempt - 1);
      vi.advanceTimersByTime(1);
      expect(driver.finish).toHaveBeenCalledTimes(attempt);
    }
    expect(vi.getTimerCount()).toBe(0);
  });

  it("upgrades a delayed task without restarting the bar at its old deadline", () => {
    const { driver, progress } = setup();
    const delayed = progress.start();
    vi.advanceTimersByTime(100);
    const immediate = progress.start({ immediate: true });
    expect(driver.start).toHaveBeenCalledTimes(1);
    immediate();
    vi.advanceTimersByTime(500);
    expect(driver.start).toHaveBeenCalledTimes(1);
    expect(driver.finish).not.toHaveBeenCalled();
    delayed();
    vi.advanceTimersByTime(60);
    expect(driver.finish).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("hands immediate work to a newer request without letting stale cleanup finish it", () => {
    const { driver, progress } = setup();
    const older = progress.start({ immediate: true });
    older();
    vi.advanceTimersByTime(100);
    const latest = progress.start({ immediate: true });
    older();
    vi.advanceTimersByTime(500);
    expect(driver.start).toHaveBeenCalledTimes(1);
    expect(driver.finish).not.toHaveBeenCalled();
    latest();
    vi.advanceTimersByTime(60);
    expect(driver.finish).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps feedback visible for a cached switch after an older slow request", () => {
    const { driver, progress } = setup();
    const older = progress.start({ immediate: true });
    vi.advanceTimersByTime(1000);
    const cached = progress.start({ immediate: true });
    older();
    cached();
    vi.advanceTimersByTime(199);
    expect(driver.start).toHaveBeenCalledTimes(1);
    expect(driver.finish).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(driver.finish).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps one bar active until every overlapping task settles", () => {
    const { driver, progress } = setup();
    const first = progress.start();
    const second = progress.start();
    vi.advanceTimersByTime(120);
    expect(driver.start).toHaveBeenCalledTimes(1);
    first();
    first();
    vi.advanceTimersByTime(500);
    expect(driver.finish).not.toHaveBeenCalled();
    second();
    vi.advanceTimersByTime(60);
    expect(driver.finish).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps a newly visible bar long enough to avoid a blink", () => {
    const { driver, progress } = setup();
    const release = progress.start();
    vi.advanceTimersByTime(120);
    release();
    vi.advanceTimersByTime(199);
    expect(driver.finish).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(driver.finish).toHaveBeenCalledTimes(1);
  });

  it("cancels a pending finish when another task starts", () => {
    const { driver, progress } = setup();
    const first = progress.start();
    vi.advanceTimersByTime(400);
    first();
    vi.advanceTimersByTime(30);
    const next = progress.start();
    vi.advanceTimersByTime(100);
    expect(driver.start).toHaveBeenCalledTimes(1);
    expect(driver.finish).not.toHaveBeenCalled();
    next();
    vi.advanceTimersByTime(60);
    expect(driver.finish).toHaveBeenCalledTimes(1);
  });

  it("does not restart the initial delay when more tasks arrive", () => {
    const { driver, progress } = setup();
    const first = progress.start();
    vi.advanceTimersByTime(100);
    const second = progress.start();
    vi.advanceTimersByTime(20);
    expect(driver.start).toHaveBeenCalledTimes(1);
    first();
    second();
    vi.runAllTimers();
    expect(driver.finish).toHaveBeenCalledTimes(1);
  });

  it("bounds forgotten work and still tracks newer tasks", () => {
    const { driver, progress } = setup();
    const forgotten = progress.start();
    vi.advanceTimersByTime(29_000);
    const next = progress.start();
    vi.advanceTimersByTime(1_000);
    expect(driver.finish).not.toHaveBeenCalled();
    forgotten();
    next();
    vi.advanceTimersByTime(60);
    expect(driver.finish).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("finishes a stranded task automatically after the watchdog expires", () => {
    const { driver, progress } = setup();
    progress.start();
    vi.advanceTimersByTime(30_060);
    expect(driver.start).toHaveBeenCalledTimes(1);
    expect(driver.finish).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("resets timers and makes releases from previous tasks harmless", () => {
    const { driver, progress } = setup();
    const stale = progress.start();
    vi.advanceTimersByTime(120);
    progress.reset();
    expect(driver.finish).toHaveBeenCalledTimes(1);
    const next = progress.start();
    stale();
    vi.advanceTimersByTime(120);
    expect(driver.start).toHaveBeenCalledTimes(2);
    expect(driver.finish).toHaveBeenCalledTimes(1);
    next();
    vi.runAllTimers();
    expect(driver.finish).toHaveBeenCalledTimes(2);
  });

  it("can cancel a pending start on unmount without rendering a bar", () => {
    const { driver, progress } = setup();
    progress.start();
    progress.reset();
    vi.runAllTimers();
    expect(driver.start).not.toHaveBeenCalled();
    expect(driver.finish).not.toHaveBeenCalled();
  });

  it("has no browser side effects during server rendering", () => {
    expect(() => startLoadingProgress()()).not.toThrow();
  });
});
