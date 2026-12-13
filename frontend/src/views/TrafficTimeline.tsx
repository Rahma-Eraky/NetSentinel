import { RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { useState, type PointerEvent } from "react";
import { clock, plural } from "../format";
import type { ActivityWindow, CaptureDetail } from "../types";

const WIDTH = 1000;
const HEIGHT = 120;
const BASE = 100;
const MIN_BINS = 6;

export function TrafficTimeline({ detail, windows, focus, time = null }: { detail: CaptureDetail; windows: ActivityWindow[]; focus: number | null; time?: number | null }) {
  const { start, bin_seconds: width, packets } = detail.summary.timeline;
  const [range, setRange] = useState<[number, number]>([0, packets.length]);
  const [hover, setHover] = useState<number | null>(null);
  const [drag, setDrag] = useState<[number, number] | null>(null);
  const [from, to] = range;
  const count = to - from;
  const peak = Math.log1p(Math.max(...packets));
  const column = WIDTH / count;
  const x = (bin: number) => (bin - from) * column;
  const binOf = (time: number) => (time - start) / width;
  const zoomed = count < packets.length;

  const clamp = (a: number, size: number): [number, number] => {
    const length = Math.min(packets.length, Math.max(Math.min(MIN_BINS, packets.length), Math.round(size)));
    const first = Math.min(packets.length - length, Math.max(0, Math.round(a)));
    return [first, first + length];
  };
  const zoom = (factor: number) => setRange(clamp(from + (count - count * factor) / 2, count * factor));
  const pan = (step: number) => setRange(clamp(from + step * count * 0.25, count));
  const at = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return Math.min(to - 1, Math.max(from, from + Math.floor(((event.clientX - box.left) / box.width) * count)));
  };
  const release = () => {
    if (drag) {
      const [a, b] = [Math.min(...drag), Math.max(...drag)];
      if (b - a >= 2) setRange(clamp(a, b - a + 1));
    }
    setDrag(null);
  };

  const marks = windows.filter((w) => w.flagged || w.also.length > 0);
  const inBin = hover === null ? [] : detail.summary.detections.filter((d) => d.from && d.to && binOf(Date.parse(d.from) / 1000) < hover + 1 && binOf(Date.parse(d.to) / 1000) >= hover);

  return (
    <figure className="px-4 pb-2 pt-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h3>Packets over time</h3>
        <p className="muted text-xs">Drag across the chart to zoom. Bar height is logarithmic.</p>
        <div className="ml-auto flex gap-1">
          <button className="btn btn-icon" aria-label="Zoom in on time" title="Zoom in" onClick={() => zoom(0.5)}><ZoomIn size={15} /></button>
          <button className="btn btn-icon" aria-label="Zoom out on time" title="Zoom out" disabled={!zoomed} onClick={() => zoom(2)}><ZoomOut size={15} /></button>
          <button className="btn btn-icon" aria-label="Show the whole capture" title="Show everything" disabled={!zoomed} onClick={() => setRange([0, packets.length])}><RotateCcw size={15} /></button>
        </div>
      </div>
      <div
        className="relative"
        tabIndex={0}
        role="group"
        aria-label="Timeline. Left and right arrows move through time, plus and minus zoom."
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") pan(-1);
          else if (e.key === "ArrowRight") pan(1);
          else if (e.key === "+" || e.key === "=") zoom(0.5);
          else if (e.key === "-") zoom(2);
          else return;
          e.preventDefault();
        }}
      >
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          preserveAspectRatio="none"
          className="h-24 w-full cursor-crosshair [@media(min-height:760px)]:h-36 touch-pan-y select-none"
          role="img"
          aria-label={`Packets over time, peak ${Math.max(...packets)} per ${width.toFixed(1)} seconds`}
          onPointerDown={(e) => { const bin = at(e); setDrag([bin, bin]); }}
          onPointerMove={(e) => { const bin = at(e); setHover(bin); if (drag) setDrag([drag[0], bin]); }}
          onPointerUp={release}
          onPointerLeave={() => { setHover(null); release(); }}
        >
          {[0.25, 0.5, 0.75].map((line) => <line key={line} x1="0" x2={WIDTH} y1={BASE - line * 92} y2={BASE - line * 92} stroke="#262c33" strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />)}
          {detail.summary.detections.map((d, i) => d.from && d.to && (
            <rect key={i} x={x(binOf(Date.parse(d.from) / 1000))} y="0" width={Math.max(3, (binOf(Date.parse(d.to) / 1000) - binOf(Date.parse(d.from) / 1000)) * column)} height={BASE} fill={d.level === "alert" ? "#ff7b25" : "#eab308"} opacity={focus === i ? 0.4 : 0.13} />
          ))}
          <g key={`${from}-${to}`}>
            {packets.slice(from, to).map((value, i) => {
              const height = value ? Math.max(2, (Math.log1p(value) / peak) * 92) : 0;
              return <rect key={i} className="grow-y" x={i * column} y={BASE - height} width={Math.max(0.8, column - Math.min(1.5, column * 0.25))} height={height} rx={column > 8 ? 2 : 0} fill={hover === from + i ? "#f1f5f9" : "#20c9df"} opacity={hover === from + i ? 1 : time !== null && (from + i) * width > time ? 0.16 : 0.8} />;
            })}
          </g>
          <line x1="0" x2={WIDTH} y1={BASE + 0.5} y2={BASE + 0.5} stroke="#38404a" vectorEffect="non-scaling-stroke" />
          {marks.map((w, i) => (
            <line key={i} x1={x(binOf(w.start))} x2={Math.max(x(binOf(w.start)) + 3, x(binOf(w.start + 5)))} y1="112" y2="112" strokeWidth="9" stroke={w.flagged ? "#8b5cf6" : "#ff7b25"} strokeDasharray={w.flagged ? undefined : "2 2"}>
              <title>{`${w.source} at ${clock(w.start)}, ${w.flagged ? "flagged by the model" : "flagged by a simpler detector"}`}</title>
            </line>
          ))}
          {time !== null && binOf(start + time) >= from && binOf(start + time) <= to && (
            <line x1={x(binOf(start + time))} x2={x(binOf(start + time))} y1="0" y2={BASE} stroke="#f1f5f9" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          )}
          {drag && <rect x={x(Math.min(...drag))} y="0" width={(Math.abs(drag[1] - drag[0]) + 1) * column} height={BASE} fill="#20c9df" opacity="0.18" />}
        </svg>
        {hover !== null && (
          <div aria-hidden className="pointer-events-none absolute top-0 z-20 whitespace-nowrap rounded-md border border-edge bg-deep px-3 py-1.5 text-xs shadow-xl" style={{ left: `${((hover - from + 0.5) / count) * 100}%`, transform: `translateX(-${((hover - from + 0.5) / count) * 100}%)` }}>
            <p className="ident font-semibold text-cyan">{clock(start + hover * width)}</p>
            <p>{plural(packets[hover], "packet")} in {width < 10 ? width.toFixed(1) : Math.round(width)} s</p>
            {inBin.map((d) => <p key={d.title} className="text-high">{d.title}</p>)}
          </div>
        )}
      </div>
      <figcaption className="muted mt-1 grid grid-cols-[auto_1fr_auto] gap-x-4 text-xs">
        <span className="ident">{clock(start + from * width)}</span>
        <span className="text-center">
          {detail.summary.detections.length > 0 && "Shaded: time range of a rule detection. "}
          {windows.length > 0 && "Marks below: violet flagged by the model, dashed orange by a simpler detector only."}
        </span>
        <span className="ident">{clock(start + to * width)}</span>
      </figcaption>
    </figure>
  );
}
