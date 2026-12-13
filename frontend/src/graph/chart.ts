import type { ChangeEvent, Host, ScanDetail } from "../types";

export type Arrangement = "address" | "role";

export interface Point {
  x: number;
  y: number;
}

export interface ChartElement {
  group: "nodes" | "edges";
  data: Record<string, string>;
  classes: string;
  position?: Point;
}

const TAU = Math.PI * 2;
const MIN_RADIUS = 150;
const FEW = 3;
const NEAR = 230;
const SPACING = 120;
const ONE_RING = 18;
const RING_GAP = 130;
export const WIDE = 1.9;
const LETTER: Record<string, string> = { critical: "C", high: "H", medium: "M", low: "L" };

export const lastOctet = (ip: string) => Number(ip.split(".")[3]);

export function ringRadius(count: number): number {
  return Math.max(MIN_RADIUS, (count * SPACING) / TAU);
}

export function onBearing(angle: number, radius: number): Point {
  return { x: Math.round(Math.sin(angle) * radius), y: Math.round(-Math.cos(angle) * radius) };
}

export function clockwise(octets: number[]): number[] {
  const order = octets.map((octet, index) => ({ octet, index })).sort((a, b) => a.octet - b.octet);
  const angles = new Array<number>(octets.length);
  order.forEach((item, rank) => (angles[item.index] = ((rank + 0.5) / octets.length) * TAU));
  return angles;
}

export function byAddress(octets: number[]): { positions: Point[]; radius: number } {
  const place = (angle: number, radius: number) => {
    const point = onBearing(angle, radius);
    return { x: Math.round(point.x * WIDE), y: point.y };
  };
  if (octets.length <= FEW) {
    const bearings = [[0.25], [0.75, 0.25], [0.75, 1 / 12, 5 / 12]][Math.max(0, octets.length - 1)];
    const angles = new Array<number>(octets.length);
    octets.map((octet, index) => ({ octet, index })).sort((a, b) => a.octet - b.octet).forEach((item, rank) => (angles[item.index] = bearings[rank] * TAU));
    return { positions: angles.map((angle) => onBearing(angle, NEAR)), radius: NEAR };
  }
  if (octets.length <= ONE_RING) {
    const radius = ringRadius(octets.length);
      return { positions: clockwise(octets).map((angle) => place(angle, radius)), radius };
  }
  const order = octets.map((octet, index) => ({ octet, index })).sort((a, b) => a.octet - b.octet);
  const positions = new Array<Point>(octets.length);
  let done = 0;
  let radius = MIN_RADIUS;
  for (;;) {
    const room = Math.min(order.length - done, Math.floor((TAU * radius) / SPACING));
    for (let slot = 0; slot < room; slot++) positions[order[done + slot].index] = place(((slot + 0.5) / room) * TAU, radius);
    done += room;
    if (done >= order.length) return { positions, radius };
    radius += RING_GAP;
  }
}

export function byRole(hosts: Host[]): Point[] {
  const columns = ["gateway", "server", "workstation", "unknown"];
  const used: Record<string, number> = {};
  return hosts.map((host) => {
    const column = columns.indexOf(host.role.role);
    const row = used[host.role.role] ?? 0;
    used[host.role.role] = row + 1;
    return { x: (column - 1.5) * 220 + Math.floor(row / 6) * 90, y: 180 + (row % 6) * 150 };
  });
}

export function hostName(host: Host): string {
  return host.label || host.hostname?.split(".")[0] || (host.role.role === "unknown" ? "role unknown" : host.role.role);
}

export function matches(host: Host, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const fields = [host.ip, host.mac, host.hostname, host.label, host.vendor, host.role.role, ...host.services, ...host.open_ports];
  return fields.some((field) => field?.toLowerCase().includes(needle));
}

function tooltip(host: Host): string {
  const found = Object.entries(host.methods).filter(([, probe]) => probe.responded).map(([name]) => name.toUpperCase()).join(", ");
  const ports = host.enumerated ? `${host.open_ports.length} open ${host.open_ports.length === 1 ? "port" : "ports"}` : "ports not enumerated";
  return [
    host.ip,
    `${hostName(host)}, role ${host.role.certainty}`,
    `${ports}, ${host.risk.findings} ${host.risk.findings === 1 ? "finding" : "findings"}`,
    found ? `answered ${found}` : "no reply in this scan",
  ].join("\n");
}

export function buildChart(detail: ScanDetail, arrangement: Arrangement, visible: (host: Host) => boolean, changes: ChangeEvent[] = []): ChartElement[] {
  const { hosts } = detail;
  const missing = changes.filter((c) => c.kind === "device_missing" && c.scan_id === detail.scan.id && c.ip);
  const fresh = new Set(changes.filter((c) => c.kind === "new_device" && c.scan_id === detail.scan.id).map((c) => c.asset_id));
  const octets = [...hosts.map((h) => lastOctet(h.ip)), ...missing.map((c) => lastOctet(c.ip as string))];
  const elements: ChartElement[] = [];
  const ring = byAddress(octets);
  const positions = arrangement === "address" ? ring.positions : byRole(hosts);

  if (arrangement === "address") {
    const wide = octets.length > FEW ? WIDE : 1;
    elements.push({ group: "nodes", data: { id: "segment", label: detail.scope.cidr.endsWith("/32") ? `Scope ${detail.scope.cidr}. Segment membership inferred` : `${detail.scope.cidr} segment, inferred. Clockwise by address`, width: String(ring.radius * 2 * wide), height: String(ring.radius * 2), few: octets.length > FEW ? "" : "yes" }, classes: "segment", position: { x: 0, y: 0 } });
  }
  elements.push({ group: "nodes", data: { id: "sensor", ip: detail.sensor.ip ?? "", label: detail.sensor.ip ? `This sensor\n${detail.sensor.ip}` : "This sensor", tip: `This sensor\n${detail.sensor.ip ?? "address not recorded"}\nevery line starts from here` }, classes: "sensor", position: { x: 0, y: 0 } });

  hosts.forEach((host, i) => {
    const score = host.risk.score === null ? "" : `  ${LETTER[host.risk.level] ?? ""} ${host.risk.score.toFixed(1)}`;
    const classes = ["host", `level-${host.risk.level}`, `role-${host.role.role}`];
    if (!host.methods.arp?.responded) classes.push("membership-inferred");
    if (!visible(host)) classes.push("dim");
    if (fresh.has(host.asset_id)) classes.push("fresh");
    const name = fresh.has(host.asset_id) ? `new, ${hostName(host)}` : hostName(host);
    const facts = host.enumerated ? `${host.open_ports.length} open ${host.open_ports.length === 1 ? "port" : "ports"}, ${host.risk.findings} ${host.risk.findings === 1 ? "finding" : "findings"}` : "ports not enumerated";
    const id = `a${host.asset_id}`;
    elements.push({ group: "nodes", data: { id, ip: host.ip, name, facts, level: host.risk.level, role: host.role.role, score: score.trim(), label: `${host.ip}\n${name}${score}`, tip: tooltip(host) }, classes: classes.join(" "), position: positions[i] });
    const observed = Object.values(host.methods).some((m) => m.responded);
    elements.push({ group: "edges", data: { id: `e${host.asset_id}`, source: "sensor", target: id }, classes: `${observed ? "observed" : "inferred"}${visible(host) ? "" : " dim"}` });
  });

  if (arrangement === "address") {
    missing.forEach((event, i) => {
      const id = `gone${event.asset_id}`;
      elements.push({ group: "nodes", data: { id, ip: event.ip as string, name: "not observed", level: "unknown", role: "unknown", score: "", label: `${event.ip}\nnot observed`, tip: `${event.ip}\nseen before, not observed in this scan\nnot proof that it was removed` }, classes: "host missing role-unknown", position: positions[hosts.length + i] });
    });
  }
  return elements;
}
