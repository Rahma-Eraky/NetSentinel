import { CircleHelp, Crosshair, Maximize, Minimize2, LocateFixed, Minus, Monitor, Pause, Play, Plus, Router, Server, KeyRound, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { LEVEL_COLOR } from "../design/marks";
import { EASE } from "../design/motion";
import type { Level } from "../types";
import type { ChartElement, Point } from "./chart";

const ICONS: Record<string, LucideIcon> = { server: Server, workstation: Monitor, gateway: Router, unknown: CircleHelp };
const LEVELS = ["critical", "high", "medium", "low"] as const;
const MOVING_LINKS = 40;
const LARGE = 60;
const FEW = 3;
const RINGS = [115, 230, 345, 460];

interface View {
  x: number;
  y: number;
  k: number;
}

const curve = (to: Point) => `M0 0 Q ${Math.round(to.x / 2 - to.y * 0.09)} ${Math.round(to.y / 2 + to.x * 0.09)} ${to.x} ${to.y}`;
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

interface Props {
  elements: ChartElement[];
  viewKey: string;
  selected: number | null;
  order: number[];
  onSelect: (assetId: number | null) => void;
  running?: boolean;
  full?: boolean;
  onFull?: () => void;
}

export function Topology({ elements, viewKey, selected, order, onSelect, running = false, full = false, onFull }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 900, h: 520 });
  const [own, setOwn] = useState<View | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [moving, setMoving] = useState(true);
  const [key, setKey] = useState(false);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; y: number; view: View; moved: boolean } | null>(null);
  const reduced = useReducedMotion();
  const animate = !reduced && moving;

  const nodes = elements.filter((e) => e.group === "nodes" && e.position && e.data.id !== "segment" && e.data.id !== "sensor");
  const segment = elements.find((e) => e.data.id === "segment");
  const sensor = elements.find((e) => e.data.id === "sensor");
  const edges = new Map(elements.filter((e) => e.group === "edges").map((e) => [e.data.target, e]));
  const large = nodes.length > LARGE;

  const fitted = useMemo<View>(() => {
    const xs = [0];
    const ys = [0];
    for (const node of nodes) {
      xs.push((node.position as Point).x - 90, (node.position as Point).x + 90);
      ys.push((node.position as Point).y - 58, (node.position as Point).y + 100);
    }
    xs.push(-100, 100);
    ys.push(-70, 100);
    if (segment && !segment.data.few) {
      xs.push(-Number(segment.data.width) / 2, Number(segment.data.width) / 2);
      ys.push(-Number(segment.data.height) / 2 - 20, Number(segment.data.height) / 2);
    }
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const room = { w: Math.max(240, size.w - 110), h: Math.max(200, size.h - 40) };
    const k = clamp(Math.min(room.w / (right - left), room.h / (bottom - top)), 0.12, 1.45);
    return { k, x: size.w / 2 - ((left + right) / 2) * k, y: size.h / 2 - ((top + bottom) / 2) * k };
  }, [elements, size]);
  const view = own ?? fitted;
  const latest = useRef(view);
  latest.current = view;

  useEffect(() => setOwn(null), [viewKey, full]);

  const zoomAt = (factor: number, x: number, y: number) => {
    const from = latest.current;
    const k = clamp(from.k * factor, 0.12, 2.6);
    setOwn({ k, x: x - ((x - from.x) / from.k) * k, y: y - ((y - from.y) / from.k) * k });
  };

  useEffect(() => {
    const element = host.current as HTMLDivElement;
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(([entry]) => {
      setSize({ w: entry.contentRect.width, h: entry.contentRect.height });
      setOwn(null);
    });
    observer?.observe(element);
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const box = element.getBoundingClientRect();
      zoomAt(Math.exp(-event.deltaY * 0.0016), event.clientX - box.left, event.clientY - box.top);
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => {
      observer?.disconnect();
      element.removeEventListener("wheel", wheel);
    };
  }, []);

  const down = (event: PointerEvent) => {
    if ((event.target as Element).closest("[data-node]")) return;
    drag.current = { x: event.clientX, y: event.clientY, view, moved: false };
  };
  const move = (event: PointerEvent) => {
    const from = drag.current;
    if (!from) return;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    if (!from.moved && Math.hypot(dx, dy) < 5) return;
    if (!from.moved) {
      from.moved = true;
      setDragging(true);
      host.current?.setPointerCapture(event.pointerId);
    }
    setOwn({ ...from.view, x: from.view.x + dx, y: from.view.y + dy });
  };
  const up = () => {
    if (drag.current && !drag.current.moved) onSelect(null);
    drag.current = null;
    setDragging(false);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") return onSelect(null);
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!step || !order.length) return;
    event.preventDefault();
    const index = selected === null ? (step > 0 ? -1 : 0) : order.indexOf(selected);
    onSelect(order[(index + step + order.length) % order.length]);
  };

  const hovered = nodes.find((n) => n.data.id === hover) ?? (hover === "sensor" ? sensor : undefined);
  const labelled = view.k > 0.5;
  let drifting = 0;

  return (
    <div className="gridded relative h-full min-h-0 overflow-hidden bg-ink">
      <div
        ref={host}
        data-testid="topology"
        tabIndex={0}
        role="application"
        aria-label="Network chart. Arrow keys move between devices by address. The table view lists the same information."
        className={`absolute inset-0 touch-none select-none focus-visible:-outline-offset-2 ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
        onKeyDown={onKeyDown}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
      >
        <svg className="size-full">
          <defs>
            <radialGradient id="halo">
              <stop offset="0%" stopColor="#20c9df" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#20c9df" stopOpacity="0" />
            </radialGradient>
            <pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="7" height="7" fill="#181b20" />
              <rect width="2" height="7" fill="#2f353d" />
            </pattern>
          </defs>
          <g style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`, transition: dragging || reduced ? "none" : "transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)" }}>
            <circle r="260" fill="url(#halo)" />
            <g aria-hidden fill="none" stroke="#20c9df">
              {RINGS.map((r, i) => <motion.circle key={r} r={r} strokeOpacity={0.13 - i * 0.025} initial={reduced ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.9, delay: i * 0.08, ease: EASE }} />)}
              <path d="M-480 0H480M0-480V480" strokeOpacity="0.05" />
            </g>
            {segment && !segment.data.few && (
              <motion.ellipse aria-hidden initial={{ opacity: 0 }} animate={{ opacity: 1, rx: Number(segment.data.width) / 2, ry: Number(segment.data.height) / 2 }} transition={{ duration: 0.8, ease: EASE }} rx={Number(segment.data.width) / 2} ry={Number(segment.data.height) / 2} fill="none" stroke="#4b5563" strokeDasharray="6 9" strokeWidth="1.2" />
            )}
            {animate && [0, 1.6, 3.2].map((delay) => <circle key={delay} aria-hidden r="52" fill="none" stroke="#20c9df" strokeWidth="1.4" className="wave" style={{ animationDelay: `${delay}s`, opacity: 0 }} />)}
            {running && !reduced && (
              <g aria-hidden className="sweep">
                {[0, 1, 2, 3, 4, 5].map((i) => <path key={i} d="M0 0 L345 0 A345 345 0 0 1 331 97 Z" fill="#20c9df" fillOpacity={0.022 + i * 0.022} transform={`rotate(${i * 12})`} />)}
                <path d="M0 0 L345 0" stroke="#20c9df" strokeWidth="2" transform="rotate(76)" />
              </g>
            )}

            {nodes.map((node) => {
              const edge = edges.get(node.data.id);
              if (!edge) return null;
              const d = curve(node.position as Point);
              const active = hover === node.data.id || node.data.id === `a${selected}`;
              const observed = edge.classes.startsWith("observed");
              const dim = node.classes.includes("dim") || (hover !== null && hover !== "sensor" && !active);
              const drift = animate && observed && !node.classes.includes("dim") && drifting++ < MOVING_LINKS;
              return (
                <g key={edge.data.id} aria-hidden style={{ opacity: dim ? 0.18 : 1, transition: "opacity 0.3s" }}>
                  <motion.path
                    initial={reduced ? false : observed ? { pathLength: 0, d } : { opacity: 0, d }}
                    animate={observed ? { pathLength: 1, d } : { opacity: 1, d }}
                    transition={{ duration: 0.7, ease: EASE }}
                    fill="none"
                    stroke={observed ? "#20c9df" : "#94a3b8"}
                    strokeOpacity={active ? 0.95 : 0.38}
                    strokeWidth={active ? 2.6 : 1.5}
                    strokeDasharray={observed ? undefined : "5 6"}
                  />
                  {active && !reduced && <path d={d} fill="none" stroke="#e6fcff" strokeOpacity="0.55" strokeWidth="1.4" className="flow" />}
                  {drift && (
                    <circle r="2.6" fill="#20c9df" opacity="0.85">
                      <animateMotion dur="4.5s" begin={`${-(drifting % 9) * 0.5}s`} repeatCount="indefinite" path={d} />
                    </circle>
                  )}
                </g>
              );
            })}

            {sensor && (
              <g data-node onPointerEnter={() => setHover("sensor")} onPointerLeave={() => setHover(null)}>
                <circle r="38" fill="#111417" stroke="#20c9df" strokeWidth="2.2" style={{ filter: "drop-shadow(0 0 14px rgb(32 201 223 / 0.55))" }} />
                <circle r="30" fill="none" stroke="#20c9df" strokeOpacity="0.3" />
                <Crosshair x={-17} y={-17} width={34} height={34} color="#20c9df" strokeWidth={1.6} aria-hidden />
                <text y="56" textAnchor="middle" fill="#f1f5f9" className="text-[13px] font-medium">This sensor</text>
                {sensor.data.ip && <text y="72" textAnchor="middle" fill="#94a3b8" className="font-mono text-[11px]">{sensor.data.ip}</text>}
              </g>
            )}

            <AnimatePresence>
              {nodes.map((node, index) => {
                const { x, y } = node.position as Point;
                const { data, classes } = node;
                const level = (data.level ?? "unknown") as Level;
                const unknown = level === "unknown" || level === "unassessed";
                const missing = classes.includes("missing");
                const color = unknown ? "#94a3b8" : level === "none" ? "#20c9df" : LEVEL_COLOR[level];
                const id = data.id.startsWith("a") ? Number(data.id.slice(1)) : null;
                const chosen = id !== null && id === selected;
                const active = chosen || hover === data.id;
                const Icon = ICONS[data.role] ?? CircleHelp;
                const dim = classes.includes("dim");
                return (
                  <motion.g key={data.id} exit={{ opacity: 0 }}>
                    <g style={{ transform: `translate(${x}px, ${y}px)`, transition: reduced ? "none" : "transform 0.7s cubic-bezier(0.22, 1, 0.36, 1)" }}>
                      <motion.g initial={reduced ? false : { opacity: 0, scale: 0.3 }} animate={{ opacity: dim ? 0.16 : missing ? 0.7 : 1, scale: 1 }} transition={{ type: "spring", stiffness: 210, damping: 18, delay: Math.min(index * 0.06, 0.7) }}>
                        <g
                          data-node
                          data-role={data.role}
                          data-ip={data.ip}
                          role="img"
                          aria-label={data.label.replace(/\s+/g, " ")}
                          className={id === null ? "" : "cursor-pointer"}
                          onClick={() => id !== null && onSelect(id)}
                          onPointerEnter={() => setHover(data.id)}
                          onPointerLeave={() => setHover(null)}
                        >
                          <g style={{ transform: active ? "scale(1.14)" : "scale(1)", transition: "transform 0.25s cubic-bezier(0.22, 1, 0.36, 1)" }}>
                            {(level === "critical" || level === "high") && animate && <circle r="34" fill="none" stroke={color} strokeWidth={level === "critical" ? 2.4 : 1.4} className="pulse" style={level === "high" ? { animationDuration: "3.4s" } : undefined} />}
                            {chosen && (
                              <motion.g initial={reduced ? false : { scale: 1.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 20 }}>
                                <circle r="45" fill="none" stroke="#20c9df" strokeWidth="1.8" strokeDasharray="18 10" className={animate ? "spin" : ""} />
                                <path d="M-58 0h9M49 0h9M0-58v9M0 49v9" stroke="#20c9df" strokeWidth="1.8" />
                              </motion.g>
                            )}
                            {active && <circle r="39" fill={color} opacity="0.14" />}
                            <circle
                              r="33"
                              fill={unknown ? "url(#hatch)" : "#181b20"}
                              stroke={color}
                              strokeWidth={unknown ? 1.5 : 2.4}
                              strokeDasharray={missing || classes.includes("membership-inferred") ? "5 5" : undefined}
                              style={large || unknown ? undefined : { filter: `drop-shadow(0 0 ${active || level === "critical" ? 12 : 6}px ${color}88)` }}
                            />
                            <Icon x={-16} y={-16} width={32} height={32} color={unknown ? "#cbd5e1" : color} strokeWidth={1.7} aria-hidden />
                            {data.score && (
                              <g transform="translate(26 -27)" aria-hidden>
                                <rect x="-19" y="-9" width="38" height="18" rx="9" fill="#090b0d" stroke={color} />
                                <text y="4" textAnchor="middle" fill={color} className="font-mono text-[10.5px] font-semibold">{data.score.replace(/\s+/g, " ")}</text>
                              </g>
                            )}
                          </g>
                          {(labelled || active) && (
                            <g>
                              <text y="54" textAnchor="middle" fill="#f1f5f9" className="font-mono text-[13px]" stroke="#090b0d" strokeWidth="4" style={{ paintOrder: "stroke" }}>{data.ip}</text>
                              <text y="70" textAnchor="middle" fill={classes.includes("fresh") ? "#20c9df" : "#94a3b8"} className="text-[12px]" stroke="#090b0d" strokeWidth="4" style={{ paintOrder: "stroke" }}>{data.name}</text>
                              {nodes.length <= FEW && data.facts && <text y="86" textAnchor="middle" fill="#94a3b8" className="font-mono text-[10.5px]" stroke="#090b0d" strokeWidth="4" style={{ paintOrder: "stroke" }}>{data.facts}</text>}
                            </g>
                          )}
                        </g>
                      </motion.g>
                    </g>
                  </motion.g>
                );
              })}
            </AnimatePresence>
          </g>
        </svg>
      </div>
      <AnimatePresence>
        {hovered && !dragging && (
          <motion.div
            key={hovered.data.id}
            aria-hidden
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="pointer-events-none absolute z-20 rounded-xl border border-edge bg-deep/95 px-3 py-2 text-xs shadow-2xl"
            style={{ left: clamp(view.x + (hovered.position as Point).x * view.k, 110, size.w - 110), top: view.y + (hovered.position as Point).y * view.k + ((hovered.position as Point).y * view.k + view.y > size.h / 2 ? -48 * view.k : 82 * view.k), translate: (hovered.position as Point).y * view.k + view.y > size.h / 2 ? "-50% -100%" : "-50% 0" }}
          >
            {hovered.data.tip.split("\n").map((line, i) => <p key={i} className={`whitespace-nowrap ${i === 0 ? "ident font-semibold text-cyan" : "muted"}`}>{line}</p>)}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {key && (
          <motion.div initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 8 }} transition={{ duration: 0.2, ease: EASE }} className="absolute bottom-3 right-14 z-10 max-w-[min(17rem,calc(100%-4.5rem))] rounded-lg border border-edge bg-deep/96 p-3 shadow-2xl">
            <Legend />
          </motion.div>
        )}
      </AnimatePresence>
      <div className="absolute bottom-3 right-3 flex flex-col gap-1">
        <button className="btn btn-icon" onClick={() => setKey(!key)} aria-expanded={key} aria-label="Chart key" title="Chart key"><KeyRound size={15} /></button>
        <button className="btn btn-icon" onClick={() => zoomAt(1.3, size.w / 2, size.h / 2)} aria-label="Zoom in" title="Zoom in"><Plus size={15} /></button>
        <button className="btn btn-icon" onClick={() => zoomAt(1 / 1.3, size.w / 2, size.h / 2)} aria-label="Zoom out" title="Zoom out"><Minus size={15} /></button>
        <button className="btn btn-icon" onClick={() => setOwn(null)} aria-label="Fit chart" title="Fit chart"><LocateFixed size={15} /></button>
        {!reduced && <button className="btn btn-icon" onClick={() => setMoving(!moving)} aria-pressed={moving} aria-label="Decorative motion" title={moving ? "Pause decorative motion" : "Play decorative motion"}>{moving ? <Pause size={15} /> : <Play size={15} />}</button>}
        {onFull && <button className="btn btn-icon" onClick={onFull} aria-pressed={full} aria-label="Fullscreen" title={full ? "Leave fullscreen" : "Fullscreen"}>{full ? <Minimize2 size={15} /> : <Maximize size={15} />}</button>}
      </div>
    </div>
  );
}

export function Legend() {
  const line = (dash: string, color: string) => (
    <svg width="22" height="8" aria-hidden><path d="M0 4h22" stroke={color} strokeWidth="2" strokeDasharray={dash} /></svg>
  );
  return (
    <ul className="muted space-y-1.5 text-xs" aria-label="Chart legend">
      <li className="flex items-center gap-2">{line("", "#20c9df")}Observed by this sensor</li>
      <li className="flex items-center gap-2">{line("4 3", "#94a3b8")}Inferred</li>
      <li className="flex items-center gap-2"><span aria-hidden className="hatched inline-block size-3 rounded-full border border-muted" />Unknown or not observed</li>
      <li className="flex flex-wrap items-center gap-x-3">
        {LEVELS.map((level) => <span key={level} className="inline-flex items-center gap-1.5"><span aria-hidden className="size-2 rounded-full" style={{ background: LEVEL_COLOR[level] }} />{level}</span>)}
      </li>
      <li className="border-t border-line pt-1.5">Waves and moving dots are decoration, not traffic</li>
    </ul>
  );
}
