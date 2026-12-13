import cytoscape, { type Core, type StylesheetJson } from "cytoscape";
import { Maximize, Minus, Plus } from "lucide-react";
import { useEffect, useRef, type KeyboardEvent } from "react";
import type { ChartElement } from "./chart";

const HATCH = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44"><path d="M-11 11L11-11M0 22L22 0M0 33L33 0M0 44L44 0M11 44L44 11M22 44L44 22M33 44L44 33" stroke="#9aa4a8" stroke-width="1" opacity="0.55"/></svg>',
)}`;

const MONO = "Iosevka, monospace";

const style = [
  { selector: "node.host", style: { width: 46, height: 46, "background-color": "#2b3135", "border-color": "#3a4247", "border-width": 2, label: "data(label)", "text-wrap": "wrap", "text-valign": "bottom", "text-margin-y": 7, color: "#e4e7e4", "font-family": MONO, "font-size": 13, "line-height": 1.25, "text-background-color": "#1b1f22", "text-background-opacity": 0.92, "text-background-padding": "2px" } },
  { selector: "node.role-server", style: { shape: "rectangle" } },
  { selector: "node.role-workstation", style: { shape: "ellipse" } },
  { selector: "node.role-gateway", style: { shape: "diamond" } },
  { selector: "node.role-unknown", style: { shape: "hexagon" } },
  { selector: "node.level-critical", style: { "border-color": "#ee6a55", "border-width": 7, "background-color": "#4a2b28" } },
  { selector: "node.level-high", style: { "border-color": "#e5944a", "border-width": 5, "background-color": "#43342a" } },
  { selector: "node.level-medium", style: { "border-color": "#d2b650", "border-width": 3.5 } },
  { selector: "node.level-low", style: { "border-color": "#84a9bf", "border-width": 2.5 } },
  { selector: "node.level-none", style: { "border-color": "#9aa4a8", "border-width": 1.5 } },
  { selector: "node.level-unassessed", style: { "border-color": "#9aa4a8", "border-style": "dashed" } },
  { selector: "node.level-unknown, node.missing", style: { "background-image": HATCH, "background-fit": "cover", "border-color": "#9aa4a8", "border-width": 1.5 } },
  { selector: "node.membership-inferred, node.missing", style: { "border-style": "dashed" } },
  { selector: "node.missing", style: { color: "#9aa4a8", opacity: 0.75 } },
  { selector: "node.sensor", style: { shape: "triangle", width: 42, height: 38, "background-color": "#1b1f22", "border-color": "#3fb5ad", "border-width": 2.5, label: "data(label)", "text-valign": "bottom", "text-margin-y": 7, color: "#9aa4a8", "font-family": MONO, "font-size": 12, "text-background-color": "#1b1f22", "text-background-opacity": 0.92, "text-background-padding": "2px" } },
  { selector: "node.segment", style: { width: "data(size)", height: "data(size)", shape: "ellipse", "background-opacity": 0, "border-width": 1.25, "border-style": "dashed", "border-color": "#6d787d", label: "data(label)", "text-valign": "top", "text-margin-y": -12, color: "#9aa4a8", "font-size": 13, "font-family": MONO, events: "no" } },
  { selector: "edge", style: { width: 1.25, "line-color": "#3fb5ad", "curve-style": "straight", opacity: 0.6 } },
  { selector: "edge.inferred", style: { "line-style": "dashed", "line-color": "#9aa4a8" } },
  { selector: "node.chosen", style: { "underlay-color": "#3fb5ad", "underlay-opacity": 0.35, "underlay-padding": 11 } },
  { selector: "edge.chosen", style: { width: 2.5, opacity: 1 } },
  { selector: ".dim", style: { opacity: 0.16 } },
] as unknown as StylesheetJson;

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
  select.current = onSelect;

  useEffect(() => {
    const cy = cytoscape({ container: host.current, style, minZoom: 0.25, maxZoom: 2.5, autoungrabify: true, boxSelectionEnabled: false });
    cy.on("tap", "node.host", (event) => {
      const id = event.target.id();
      if (id.startsWith("a")) select.current(Number(id.slice(1)));
    });
    cy.on("tap", (event) => {
      if (event.target === cy) select.current(null);
    });
    cy.on("mouseover", "node.host", () => host.current && (host.current.style.cursor = "pointer"));
    cy.on("mouseout", "node.host", () => host.current && (host.current.style.cursor = ""));
    graph.current = cy;
    (window as unknown as { netsentinelChart?: Core }).netsentinelChart = cy;
    const observer = new ResizeObserver(() => {
      cy.resize();
      cy.fit(undefined, 28);
    });
    observer.observe(host.current as HTMLDivElement);
    document.fonts?.ready.then(() => cy.style().update());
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
    cy.batch(() => {
      cy.elements().remove();
      cy.add(structuredClone(elements) as cytoscape.ElementDefinition[]);
    });
    cy.layout({ name: "preset", fit: false }).run();
    if (shownKey.current !== viewKey) {
      cy.fit(undefined, 28);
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
    if (cy) cy.zoom({ level: cy.zoom() * factor, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } });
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
    <div className="relative h-full min-h-0">
      <div ref={host} data-testid="topology" tabIndex={0} onKeyDown={onKeyDown} role="application" aria-label="Network chart. Arrow keys move between devices by address. The table view lists the same information." className="h-full w-full focus-visible:-outline-offset-2" />
      <div className="absolute right-3 top-3 flex flex-col gap-1 bg-graphite">
        <button className="btn btn-icon" onClick={() => zoom(1.25)} aria-label="Zoom in"><Plus size={16} /></button>
        <button className="btn btn-icon" onClick={() => zoom(0.8)} aria-label="Zoom out"><Minus size={16} /></button>
        <button className="btn btn-icon" onClick={() => graph.current?.fit(undefined, 28)} aria-label="Fit chart"><Maximize size={16} /></button>
      </div>
    </div>
  );
}

export function Legend() {
  const line = (dash: string, color: string) => (
    <svg width="26" height="8" aria-hidden><path d="M0 4h26" stroke={color} strokeWidth="1.5" strokeDasharray={dash} /></svg>
  );
  return (
    <ul className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-contour px-3 py-2 text-xs muted" aria-label="Chart legend">
      <li className="flex items-center gap-2">{line("", "#3fb5ad")} Observed: answered this sensor</li>
      <li className="flex items-center gap-2">{line("4 3", "#9aa4a8")} Inferred: shared segment or membership</li>
      <li className="flex items-center gap-2"><span aria-hidden className="hatched inline-block size-3.5 border border-pencil" /> Unknown: not enumerated or not observed</li>
      <li>Square server, circle workstation, diamond gateway, hexagon unknown</li>
      <li>Thicker outline and number: higher priority score</li>
    </ul>
  );
}
