import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AD_WAIT_SECONDS, AdGateModal } from "@/components/vault/AdGateModal";

function gate() {
  return render(
    <AdGateModal
      open
      onOpenChange={() => {}}
      title="Physics — Formula Sheet"
      fileName="Physics - Formula Sheet"
      source={{ kind: "sheet", markdown: "## Hi", credit: "c" }}
    />,
  );
}
const tick = (seconds: number) => act(() => void vi.advanceTimersByTime(seconds * 1000));
const setVisibility = (state: "visible" | "hidden") =>
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });

describe("download gate", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    setVisibility("visible");
    vi.useRealTimers();
  });

  it("waits 30 seconds", () => {
    expect(AD_WAIT_SECONDS).toBe(30);
  });

  it("keeps the download locked until the countdown reaches zero", () => {
    gate();
    expect(screen.getByRole("button", { name: "Unlocking in 30s..." })).toBeDisabled();
    tick(29);
    expect(screen.getByRole("button", { name: "Unlocking in 1s..." })).toBeDisabled();
    tick(1);
    expect(screen.getByRole("button", { name: "Download File Now" })).toBeEnabled();
  });

  it("pauses the countdown while the tab is hidden", () => {
    gate();
    tick(10);
    setVisibility("hidden");
    tick(60);
    expect(screen.getByRole("button", { name: "Unlocking in 20s..." })).toBeDisabled();
    setVisibility("visible");
    tick(20);
    expect(screen.getByRole("button", { name: "Download File Now" })).toBeEnabled();
  });
});
