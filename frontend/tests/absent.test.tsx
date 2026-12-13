import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ChangeEvent, ScanDetail } from "../src/types";
import { ChartView } from "../src/views/ChartView";

vi.mock("../src/graph/Topology", async (original) => ({ ...(await original<object>()), Topology: () => <div data-testid="topology" /> }));

afterEach(cleanup);

const detail = { scan: { id: 5 }, scope: { cidr: "192.168.56.102/32", interface: "vboxnet0" }, sensor: { ip: "192.168.56.1" }, hosts: [], findings: [] } as unknown as ScanDetail;
const gone = { kind: "device_missing", scan_id: 5, asset_id: 1, ip: "192.168.56.102" } as ChangeEvent;

const show = (changes: ChangeEvent[]) =>
  render(<ChartView space="live" detail={detail} changes={changes} selected={null} onSelect={() => {}} onChanged={() => {}} onFinding={() => {}} />);

describe("a scan that nothing answered", () => {
  it("still charts devices that were seen before", () => {
    show([gone]);
    expect(screen.getByTestId("topology")).toBeTruthy();
    expect(screen.getByText(/Not observed does not mean removed/)).toBeTruthy();
  });

  it("shows the empty state when nothing was ever seen", () => {
    show([]);
    expect(screen.queryByTestId("topology")).toBeNull();
    expect(screen.getByRole("heading", { name: "No devices answered" })).toBeTruthy();
  });
});
