import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Scan } from "../src/types";
import { CompareView } from "../src/views/CompareView";

const asked: (string | null)[] = [];
vi.mock("../src/api", () => ({
  useResource: (path: string | null) => {
    asked.push(path);
    return { data: undefined, error: undefined, loading: false, reload: () => {} };
  },
}));

afterEach(() => {
  cleanup();
  asked.length = 0;
});

const scan = (id: number, profile: string) => ({ id, profile, status: "completed", finished_at: null }) as unknown as Scan;

describe("which scans are compared first", () => {
  it("skips scans that examined no ports when two others exist", () => {
    render(<CompareView space="live" scans={[scan(1, "discovery"), scan(2, "standard"), scan(3, "standard"), scan(5, "discovery")]} pair={null} onPair={() => {}} />);
    expect(asked).toContain("/live/compare?before=2&after=3");
  });

  it("falls back to first and last when there are not two", () => {
    render(<CompareView space="live" scans={[scan(1, "discovery"), scan(2, "standard")]} pair={null} onPair={() => {}} />);
    expect(asked).toContain("/live/compare?before=1&after=2");
    expect(screen.getByRole("heading", { name: "Before and after" })).toBeTruthy();
  });
});
