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
const MIN_RADIUS = 230;
const SPACING = 104;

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

export function byRole(hosts: Host[]): Point[] {
  const columns = ["gateway", "server", "workstation", "unknown"];
  const used: Record<string, number> = {};
  return hosts.map((host) => {
    const column = columns.indexOf(host.role.role);
    const row = used[host.role.role] ?? 0;
    used[host.role.role] = row + 1;
    return { x: (column - 1.5) * 190 + Math.floor(row / 6) * 70, y: 150 + (row % 6) * 105 };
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

export function buildChart(detail: ScanDetail, arrangement: Arrangement, visible: (host: Host) => boolean, changes: ChangeEvent[] = []): ChartElement[] {
  const { hosts } = detail;
  const missing = changes.filter((c) => c.kind === "device_missing" && c.scan_id === detail.scan.id && c.ip);
  const fresh = new Set(changes.filter((c) => c.kind === "new_device" && c.scan_id === detail.scan.id).map((c) => c.asset_id));
  const octets = [...hosts.map((h) => lastOctet(h.ip)), ...missing.map((c) => lastOctet(c.ip as string))];
  const radius = ringRadius(octets.length);
  const elements: ChartElement[] = [];
  const positions = arrangement === "address" ? clockwise(octets).map((angle) => onBearing(angle, radius)) : byRole(hosts);

  if (arrangement === "address") {
    elements.push({ group: "nodes", data: { id: "segment", label: detail.scope.cidr.endsWith("/32") ? `Scope ${detail.scope.cidr}. Segment membership inferred` : `${detail.scope.cidr} segment, inferred. Clockwise by address`, size: String(radius * 2) }, classes: "segment", position: { x: 0, y: 0 } });
  }
  const sensorOctet = detail.sensor.ip ? `.${lastOctet(detail.sensor.ip)}` : "";
  elements.push({ group: "nodes", data: { id: "sensor", label: `this sensor ${sensorOctet}` }, classes: "sensor", position: { x: 0, y: 0 } });

  hosts.forEach((host, i) => {
    const score = host.risk.score === null ? "" : `  ${host.risk.score.toFixed(1)}`;
    const classes = ["host", `level-${host.risk.level}`, `role-${host.role.role}`];
    if (!host.methods.arp?.responded) classes.push("membership-inferred");
    if (!visible(host)) classes.push("dim");
    if (fresh.has(host.asset_id)) classes.push("fresh");
    const name = fresh.has(host.asset_id) ? `new, ${hostName(host)}` : hostName(host);
    const id = `a${host.asset_id}`;
    elements.push({ group: "nodes", data: { id, label: `.${lastOctet(host.ip)}${score}\n${name}` }, classes: classes.join(" "), position: positions[i] });
    const observed = Object.values(host.methods).some((m) => m.responded);
    elements.push({ group: "edges", data: { id: `e${host.asset_id}`, source: "sensor", target: id }, classes: `${observed ? "observed" : "inferred"}${visible(host) ? "" : " dim"}` });
  });

  if (arrangement === "address") {
    missing.forEach((event, i) => {
      const id = `gone${event.asset_id}`;
      elements.push({ group: "nodes", data: { id, label: `.${lastOctet(event.ip as string)}\nnot observed` }, classes: "host missing", position: positions[hosts.length + i] });
    });
  }
  return elements;
}
