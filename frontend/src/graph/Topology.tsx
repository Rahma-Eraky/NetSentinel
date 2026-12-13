import cytoscape, { type Core, type StylesheetJson } from "cytoscape";
import { Maximize, Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { LEVEL_COLOR } from "../design/marks";
import { still } from "../design/motion";
import type { ChartElement } from "./chart";

const svg = (body: string, size = 24) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${body}</svg>`)}`;

const icon = (paths: string, hatched = false) =>
  svg(
    `${hatched ? '<path d="M-6 6L6-6M0 24L24 0M18 30L30 18M0 12L12 0M12 24L24 12" stroke="#9db0cc" stroke-width="0.6" opacity="0.5"/>' : ""}<g transform="translate(4.8 4.8) scale(0.6)" fill="none" stroke="#e8eef8" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${paths}</g>`,
  );

const ICONS: Record<string, string> = {
  server: '<rect x="3" y="3" width="18" height="7.5" rx="2"/><rect x="3" y="13.5" width="18" height="7.5" rx="2"/><path d="M7 6.8h.01M7 17.2h.01M12 6.8h5M12 17.2h5"/>',
  workstation: '<rect x="2.5" y="3.5" width="19" height="13" rx="2"/><path d="M8.5 21h7M12 16.5V21"/>',
  gateway: '<rect x="2.5" y="13" width="19" height="8" rx="2"/><path d="M6.5 17h.01M10.5 17h.01M15 13V9M11.5 6.5a5 5 0 0 1 7 0M9 3.8a8.5 8.5 0 0 1 12 0"/>',
  unknown: '<path d="M8.6 8.5a3.5 3.5 0 0 1 6.8 1.1c0 2.4-3.4 3-3.4 5.2M12 19h.01"/>',
};

const tint = (hex: string) => {
  const channel = (at: number) => Math.round(parseInt(hex.slice(at, at + 2), 16) * 0.3 + [17, 28, 46][(at - 1) / 2] * 0.7);
  return `rgb(${channel(1)},${channel(3)},${channel(5)})`;
};

const MONO = "Iosevka, monospace";
const label = { "font-family": MONO, "text-wrap": "wrap", "text-valign": "bottom", "text-margin-y": 10, "text-background-color": "#080d18", "text-background-opacity": 0.88, "text-background-padding": "3px", "text-background-shape": "roundrectangle", "line-height": 1.3 };

const LEVELS = ["critical", "high", "medium", "low"] as const;

const style = [
  { selector: "node.host", style: { ...label, width: 72, height: 72, shape: "round-rectangle", "background-color": "#182740", "border-color": "#4b6390", "border-width": 2, "background-width": "100%", "background-height": "100%", label: "data(label)", color: "#e8eef8", "font-size": 15, "transition-property": "border-width, underlay-opacity, opacity", "transition-duration": "0.18s" } },
  ...Object.entries(ICONS).map(([role, paths]) => ({ selector: `node.role-${role}`, style: { "background-image": icon(paths) } })),
  ...Object.entries(ICONS).map(([role, paths]) => ({ selector: `node.role-${role}.level-unknown, node.role-${role}.missing`, style: { "background-image": icon(paths, true) } })),
  ...LEVELS.map((level) => ({ selector: `node.level-${level}`, style: { "border-color": LEVEL_COLOR[level], "border-width": level === "critical" ? 5 : level === "high" ? 4 : 3, "background-color": tint(LEVEL_COLOR[level]), "underlay-color": LEVEL_COLOR[level], "underlay-opacity": level === "critical" ? 0.22 : level === "high" ? 0.16 : 0, "underlay-padding": 11, "underlay-shape": "round-rectangle" } })),
  { selector: "node.level-unassessed", style: { "border-color": "#9db0cc", "border-style": "dashed" } },
  { selector: "node.level-unknown, node.missing", style: { "border-color": "#9db0cc", "border-width": 1.5 } },
  { selector: "node.membership-inferred, node.missing", style: { "border-style": "dashed" } },
  { selector: "node.missing", style: { color: "#9db0cc", opacity: 0.75 } },
  { selector: "node.sensor", style: { ...label, width: 60, height: 60, shape: "ellipse", "background-color": "#0c2433", "border-color": "#22d3ee", "border-width": 2.5, "background-image": svg('<g transform="translate(4.8 4.8) scale(0.6)" fill="none" stroke="#22d3ee" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="2"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.9 4.9a10 10 0 0 0 0 14.2M19.1 4.9a10 10 0 0 1 0 14.2"/></g>'), "background-width": "100%", "background-height": "100%", label: "data(label)", color: "#9db0cc", "font-size": 13 } },
  { selector: "node.segment", style: { width: "data(width)", height: "data(height)", shape: "ellipse", "background-color": "#22d3ee", "background-opacity": 0.025, "border-width": 1.25, "border-style": "dashed", "border-color": "#4b6390", label: "data(label)", "text-valign": "top", "text-margin-y": -16, color: "#9db0cc", "font-size": 13, "font-family": MONO, events: "no" } },
  { selector: "edge", style: { width: 2, "line-color": "#22d3ee", "curve-style": "straight", opacity: 0.55, "transition-property": "width, opacity", "transition-duration": "0.18s" } },
  { selector: "edge.inferred", style: { "line-style": "dashed", "line-color": "#9db0cc" } },
  { selector: "node.hovered", style: { "underlay-color": "#22d3ee", "underlay-opacity": 0.2, "underlay-padding": 11, "underlay-shape": "round-rectangle" } },
  { selector: "node.chosen", style: { "underlay-color": "#22d3ee", "underlay-opacity": 0.38, "underlay-padding": 14, "underlay-shape": "round-rectangle" } },
  { selector: "edge.chosen", style: { width: 3.5, opacity: 1 } },
  { selector: ".dim", style: { opacity: 0.14 } },
] as unknown as StylesheetJson;

const PADDING = 24;

function frame(cy: Core, animate: boolean) {
  const apply = () => {
    cy.fit(undefined, PADDING);
    if (cy.zoom() > 1.25) {
      cy.zoom(1.25);
      cy.center();
    }
  };
  if (!animate || still()) return apply();
  const from = { zoom: cy.zoom(), pan: { ...cy.pan() } };
  apply();
  const to = { zoom: cy.zoom(), pan: { ...cy.pan() } };
  cy.viewport(from);
  cy.stop().animate({ zoom: to.zoom, pan: to.pan }, { duration: 320, easing: "ease-out-cubic" });
}

interface Props {
  elements: ChartElement[];
  viewKey: string;
  selected: number | null;
  order: number[];
  onSelect: (assetId: number | null) => void;
}

export function Topology({ elements, viewKey, selected, order, onSelect }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const graph = useRef<Core | null>(null);
  const select = useRef(onSelect);
  const shownKey = useRef("");
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  select.current = onSelect;

  useEffect(() => {
    const cy = cytoscape({ container: host.current, style, minZoom: 0.2, maxZoom: 2.5, autoungrabify: true, boxSelectionEnabled: false });
    cy.on("tap", "node.host", (event) => {
      const id = event.target.id();
      if (id.startsWith("a")) select.current(Number(id.slice(1)));
    });
    cy.on("tap", (event) => {
      if (event.target === cy) select.current(null);
    });
    cy.on("mouseover", "node.host, node.sensor", (event) => {
      const node = event.target;
      node.addClass("hovered");
      const at = node.renderedPosition();
      setTip({ x: at.x, y: at.y - node.renderedOuterHeight() / 2 - 8, text: node.data("tip") });
      if (host.current) host.current.style.cursor = node.hasClass("sensor") ? "" : "pointer";
    });
    cy.on("mouseout", "node.host, node.sensor", (event) => {
      event.target.removeClass("hovered");
      setTip(null);
      if (host.current) host.current.style.cursor = "";
    });
    cy.on("pan zoom", () => setTip(null));
    graph.current = cy;
    (window as unknown as { netsentinelChart?: Core }).netsentinelChart = cy;
    const observer = new ResizeObserver(() => {
      cy.resize();
      frame(cy, false);
    });
    observer.observe(host.current as HTMLDivElement);
    document.fonts?.ready.then(() => !cy.destroyed() && cy.style().update());
    return () => {
      observer.disconnect();
      cy.destroy();
      graph.current = null;
      shownKey.current = "";
    };
  }, []);

  useEffect(() => {
    const cy = graph.current;
    if (!cy) return;
    setTip(null);
    cy.batch(() => {
      cy.elements().remove();
      cy.add(structuredClone(elements) as cytoscape.ElementDefinition[]);
    });
    cy.layout({ name: "preset", fit: false }).run();
    if (shownKey.current !== viewKey) {
      frame(cy, shownKey.current !== "");
      shownKey.current = viewKey;
    }
  }, [elements, viewKey]);

  useEffect(() => {
    const cy = graph.current;
    if (!cy) return;
    cy.elements().removeClass("chosen");
    if (selected !== null) cy.$(`#a${selected}, #e${selected}`).addClass("chosen");
  }, [selected, elements]);

  const zoom = (factor: number) => {
    const cy = graph.current;
    if (!cy) return;
    const next = { level: cy.zoom() * factor, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } };
    if (still()) cy.zoom(next);
    else cy.stop().animate({ zoom: next }, { duration: 180 });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") return onSelect(null);
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!step || !order.length) return;
    event.preventDefault();
    const index = selected === null ? (step > 0 ? -1 : 0) : order.indexOf(selected);
    onSelect(order[(index + step + order.length) % order.length]);
  };

  return (
    <div className="gridded relative h-full min-h-0 overflow-hidden">
      <div ref={host} data-testid="topology" tabIndex={0} onKeyDown={onKeyDown} role="application" aria-label="Network chart. Arrow keys move between devices by address. The table view lists the same information." className="h-full w-full focus-visible:-outline-offset-2" />
      {tip && (
        <div aria-hidden className="enter pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-md border border-edge bg-deep px-3 py-2 text-xs shadow-xl" style={{ left: tip.x, top: tip.y }}>
          {tip.text.split("\n").map((line, i) => <p key={i} className={`whitespace-nowrap ${i === 0 ? "ident font-semibold text-cyan" : "muted"}`}>{line}</p>)}
        </div>
      )}
      <div className="absolute right-3 top-3 flex flex-col gap-1">
        <button className="btn btn-icon" onClick={() => zoom(1.25)} aria-label="Zoom in" title="Zoom in"><Plus size={16} /></button>
        <button className="btn btn-icon" onClick={() => zoom(0.8)} aria-label="Zoom out" title="Zoom out"><Minus size={16} /></button>
        <button className="btn btn-icon" onClick={() => graph.current && frame(graph.current, true)} aria-label="Fit chart" title="Fit chart"><Maximize size={16} /></button>
      </div>
    </div>
  );
}

export function Legend() {
  const line = (dash: string, color: string) => (
    <svg width="26" height="8" aria-hidden><path d="M0 4h26" stroke={color} strokeWidth="2" strokeDasharray={dash} /></svg>
  );
  return (
    <ul className="muted flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-line px-4 py-2 text-xs" aria-label="Chart legend">
      <li className="flex items-center gap-2">{line("", "#22d3ee")} Observed: answered this sensor</li>
      <li className="flex items-center gap-2">{line("4 3", "#9db0cc")} Inferred: shared segment or membership</li>
      <li className="flex items-center gap-2"><span aria-hidden className="hatched inline-block size-3.5 rounded-sm border border-muted" /> Unknown: not enumerated or not observed</li>
      <li className="flex items-center gap-2">
        {LEVELS.map((level) => <span key={level} className="inline-flex items-center gap-1"><span aria-hidden className="size-2.5 rounded-sm" style={{ background: LEVEL_COLOR[level] }} />{level}</span>)}
      </li>
    </ul>
  );
}
