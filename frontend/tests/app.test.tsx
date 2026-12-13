import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, takeToken } from "../src/api";
import { App } from "../src/App";
import { GradeMark, LevelMark } from "../src/design/marks";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe("connection", () => {
  it("explains how to connect when there is no token", () => {
    render(<App hasToken={false} />);
    expect(screen.getByRole("heading", { name: "This tab is not connected" })).toBeTruthy();
  });

  it("moves the token out of the address bar", () => {
    window.location.hash = "#token=abc-123_X";
    expect(takeToken()).toBe("abc-123_X");
    expect(window.location.hash).toBe("");
  });

  it("turns a network failure into an instruction", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("failed")));
    await expect(api.get("/status")).rejects.toThrow("Check that it is still running");
  });

  it("shows the server's reason for a refusal", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: "8.8.8.0/24 is not inside a private range." }), { status: 422 })));
    await expect(api.post("/live/scopes", {})).rejects.toThrow("not inside a private range");
  });
});

describe("marks", () => {
  it("never relies on colour alone", () => {
    render(<><LevelMark level="critical" /><GradeMark grade="possible" /></>);
    expect(screen.getByText("Critical")).toBeTruthy();
    expect(screen.getByText("C")).toBeTruthy();
    expect(screen.getByText("Possible")).toBeTruthy();
  });
});
