import type { Conversation } from "../types";

export interface Link {
  key: string;
  a: string;
  b: string;
  packets: number;
  bytes: number;
  first: number;
  last: number;
}

export function links(conversations: Conversation[], start: number): Link[] {
  const found = new Map<string, Link>();
  for (const c of conversations) {
    const [a, b] = [c.client, c.server].sort();
    const key = `${a} ${b}`;
    const first = Date.parse(c.first) / 1000 - start;
    const last = Date.parse(c.last) / 1000 - start;
    const link = found.get(key);
    if (!link) found.set(key, { key, a, b, packets: c.packets, bytes: c.bytes, first, last });
    else Object.assign(link, { packets: link.packets + c.packets, bytes: link.bytes + c.bytes, first: Math.min(link.first, first), last: Math.max(link.last, last) });
  }
  return [...found.values()].sort((x, y) => y.bytes - x.bytes);
}

export function packetsBy(bins: number[], width: number, time: number): number {
  const done = Math.floor(time / width);
  return bins.slice(0, done + 1).reduce((sum, value) => sum + value, 0);
}

export const SPEEDS = [1, 10, 30, 60, 120, 300];

export const usualSpeed = (duration: number) => SPEEDS.find((speed) => speed >= duration / 30) ?? SPEEDS[SPEEDS.length - 1];
