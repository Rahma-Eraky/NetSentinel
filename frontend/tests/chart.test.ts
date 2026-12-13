import { describe, expect, it } from "vitest";
import { priorityBand } from "../src/format";
import { buildChart, clockwise, matches } from "../src/graph/chart";
import type { ChangeEvent, Host, ScanDetail } from "../src/types";

function host(last: number, extra: Partial<Host> = {}): Host {
  return {
    asset_id: last, ip: `10.77.0.${last}`, mac: "02:00:00:00:00:01", vendor: null, hostname: null, label: null, importance: 2,
    methods: { arp: { responded: true } }, enumerated: true, scanned_ports: {}, os_matches: [],
    role: { role: "server", certainty: "inferred", basis: "" }, open_ports: ["tcp/23"], services: ["telnet"], ports: [],
    risk: { level: "high", score: 7.5, findings: 1, unassessed: 0 }, first_seen: "", last_seen: "", ...extra,
  };
}

const detail = (hosts: Host[]) =>
  ({ scan: { id: 2 }, scope: { cidr: "10.77.0.0/24" }, sensor: { ip: "10.77.0.5" }, hosts, findings: [] }) as unknown as ScanDetail;

const byId = (elements: ReturnType<typeof buildChart>, id: string) => elements.find((e) => e.data.id === id);

describe("chart model", () => {
  it("orders devices clockwise by address with even spacing", () => {
    const angles = clockwise([200, 10, 90]);
    expect(angles[1]).toBeLessThan(angles[2]);
    expect(angles[2]).toBeLessThan(angles[0]);
    expect(angles[2] - angles[1]).toBeCloseTo(angles[0] - angles[2]);
  });

  it("draws only observed reachability as solid and marks the segment inferred", () => {
    const elements = buildChart(detail([host(10), host(41, { methods: { arp: { responded: false } } })]), "address", () => true);
    expect(byId(elements, "e10")?.classes).toBe("observed");
    expect(byId(elements, "e41")?.classes).toBe("inferred");
    expect(byId(elements, "a41")?.classes).toContain("membership-inferred");
    expect(byId(elements, "segment")?.data.label).toContain("inferred");
  });

  it("never invents links between devices", () => {
    const edges = buildChart(detail([host(10), host(20), host(30)]), "address", () => true).filter((e) => e.group === "edges");
    expect(edges.every((e) => e.data.source === "sensor")).toBe(true);
  });

  it("dims filtered devices instead of removing them", () => {
    const elements = buildChart(detail([host(10), host(20)]), "address", (h) => h.asset_id === 10);
    expect(byId(elements, "a20")?.classes).toContain("dim");
  });

  it("shows missing and new devices from the change record", () => {
    const changes = [
      { kind: "device_missing", scan_id: 2, ip: "10.77.0.41", asset_id: 41 },
      { kind: "new_device", scan_id: 2, ip: "10.77.0.10", asset_id: 10 },
      { kind: "device_missing", scan_id: 1, ip: "10.77.0.99", asset_id: 99 },
    ] as ChangeEvent[];
    const elements = buildChart(detail([host(10)]), "address", () => true, changes);
    expect(byId(elements, "gone41")?.data.label).toContain("not observed");
    expect(byId(elements, "gone99")).toBeUndefined();
    expect(byId(elements, "a10")?.data.label).toContain("new");
  });

  it("searches addresses, ports and services", () => {
    expect(matches(host(10), "telnet")).toBe(true);
    expect(matches(host(10), "tcp/23")).toBe(true);
    expect(matches(host(10), "10.77.0.10")).toBe(true);
    expect(matches(host(10), "smtp")).toBe(false);
  });

  it("bands priority scores like the backend", () => {
    expect([9, 7, 4, 0.1, null].map(priorityBand)).toEqual(["critical", "high", "medium", "low", "unassessed"]);
  });
});
