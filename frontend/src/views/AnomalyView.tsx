import { BrainCircuit, Gauge, ListChecks, Sigma } from "lucide-react";
import { useState } from "react";
import { Stat } from "../design/layout";
import { Loading, Notice } from "../design/marks";
import { clock, plural } from "../format";
import type { ActivityWindow, AnomalyResult, CaptureBrief, CaptureDetail } from "../types";
import { EvaluationPanel } from "./EvaluationPanel";

const DETECTOR: Record<string, string> = { robust_distance: "distance from baseline", fixed_rules: "fixed limits" };

function Scores({ windows }: { windows: ActivityWindow[] }) {
  const [hover, setHover] = useState<ActivityWindow | null>(null);
  const first = Math.min(...windows.map((w) => w.start));
  const span = Math.max(1, Math.max(...windows.map((w) => w.start)) - first);
  const low = Math.min(...windows.map((w) => w.score));
  const spread = Math.max(0.01, Math.max(...windows.map((w) => w.score)) - low);
  const x = (w: ActivityWindow) => 2 + ((w.start - first) / span) * 96;
  const y = (w: ActivityWindow) => 90 - ((w.score - low) / spread) * 80;
  const ordered = [...windows].sort((a, b) => Number(a.flagged) - Number(b.flagged));
  return (
    <figure className="panel border-violet/40 p-3">
      <h3>Anomaly score of every window</h3>
      <p className="muted text-xs">Higher means easier to isolate from the baseline. A score is not a probability of attack.</p>
      <div className="relative mt-2 h-44" onPointerLeave={() => setHover(null)}>
        <svg className="size-full" role="img" aria-label={`Scores of ${windows.length} windows over time, ${windows.filter((w) => w.flagged).length} flagged by the model`}>
          {[10, 50, 90].map((line) => <line key={line} x1="0" x2="100%" y1={`${line}%`} y2={`${line}%`} stroke="#223352" strokeDasharray="3 5" />)}
          {ordered.map((w) => (
            <circle
              key={`${w.source}-${w.start}`}
              cx={`${x(w)}%`}
              cy={`${y(w)}%`}
              r={hover === w ? 7 : w.flagged ? 5 : w.also.length ? 4 : 2.5}
              fill={w.flagged ? "#8b5cf6" : w.also.length ? "transparent" : "#4b6390"}
              stroke={w.flagged ? "#b9a1ff" : w.also.length ? "#f97316" : "none"}
              strokeWidth="1.5"
              onPointerEnter={() => setHover(w)}
            />
          ))}
        </svg>
        {hover && (
          <div aria-hidden className="pointer-events-none absolute z-20 whitespace-nowrap rounded-md border border-edge bg-deep px-3 py-1.5 text-xs shadow-xl" style={{ left: `${x(hover)}%`, top: `${y(hover)}%`, transform: `translate(-${x(hover)}%, ${y(hover) < 45 ? "12px" : "calc(-100% - 12px)"})` }}>
            <p className="ident font-semibold text-lilac">{hover.source} at {clock(hover.start)}</p>
            <p>score <span className="ident">{hover.score.toFixed(2)}</span>{hover.flagged ? ", flagged" : ""}</p>
            {hover.differences.slice(0, 3).map((d) => <p key={d.feature} className="muted">{d.feature} {d.value}, usually {d.usual}</p>)}
          </div>
        )}
      </div>
      <ul className="muted mt-1 flex flex-wrap gap-x-5 text-xs">
        <li className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-full bg-violet" />Flagged by the model</li>
        <li className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-full border border-high" />Flagged by a simpler detector only</li>
        <li className="flex items-center gap-2"><span aria-hidden className="size-2 rounded-full bg-edge" />Not flagged</li>
      </ul>
    </figure>
  );
}

interface Props {
  capture: CaptureDetail;
  others: CaptureBrief[];
  baseline: number | null;
  onBaseline: (id: number | null) => void;
  result?: AnomalyResult;
  error?: string;
  loading: boolean;
}

export function AnomalyView({ capture, others, baseline, onBaseline, result, error, loading }: Props) {
  const windows = result?.windows ?? [];
  const byModel = windows.filter((w) => w.flagged).length;
  const flagged = windows.filter((w) => w.flagged || w.also.length > 0).sort((a, b) => Number(b.flagged) - Number(a.flagged) || b.score - a.score);
  return (
    <div className="space-y-3">
      <section className="panel border-violet/50 bg-[linear-gradient(120deg,rgb(139_92_246/0.14),transparent_55%)] p-4">
        <div className="flex flex-wrap items-start gap-4">
          <span aria-hidden className="flex size-11 items-center justify-center rounded-lg border border-violet/60 bg-violet/15 text-lilac"><BrainCircuit size={22} /></span>
          <div className="min-w-0 flex-1 basis-64">
            <h2>Unusual activity</h2>
            <p className="muted max-w-3xl text-sm">
              An Isolation Forest learns how each host behaves in five-second windows of the baseline, then marks windows that are easier to isolate than 99% of them.
              Unusual is not the same as malicious, and it can only be as normal as the baseline you choose.
            </p>
          </div>
          <label className="flex flex-col gap-1 text-sm">
            <span>Compare {capture.name} with normal traffic from</span>
            <select className="field" value={baseline ?? ""} onChange={(e) => onBaseline(e.target.value ? Number(e.target.value) : null)}>
              <option value="">choose a baseline</option>
              {others.map((c) => <option key={c.id} value={c.id}>{c.name}, {plural(c.windows, "window")}</option>)}
            </select>
          </label>
        </div>
      </section>
      {others.length === 0 && <Notice tone="info">Import a second capture of ordinary activity to use as the baseline.</Notice>}
      {error && <Notice tone="error" title="Could not compare">{error}</Notice>}
      {loading && <Loading what="comparison" />}
      {result && result.baseline_detections > 0 && (
        <Notice tone="warning">The baseline itself matches {plural(result.baseline_detections, "traffic rule")}. Activity like that will look normal.</Notice>
      )}
      {result && (
        <>
          <p role="status" className="enter rounded-md border border-violet/40 bg-violet/10 px-3 py-2 text-sm">{plural(byModel, "window")} of {windows.length} flagged by the model, {flagged.length - byModel} more by a simpler detector only.</p>
          <div className="stagger grid gap-3 sm:grid-cols-3">
            <Stat icon={Sigma} label="Windows compared" value={windows.length} hint={`against ${plural(result.baseline_windows, "baseline window")}`} />
            <Stat icon={BrainCircuit} label="Flagged by the model" value={byModel} hint="Isolation Forest" tint="text-lilac" />
            <Stat icon={ListChecks} label="Simpler detectors only" value={flagged.length - byModel} hint="distance or fixed limits" tint="text-high" />
          </div>
          {windows.length > 0 && <Scores windows={windows} />}
          {flagged.length > 0 && (
            <section className="panel overflow-hidden">
              <div className="panel-head"><Gauge size={16} aria-hidden className="text-lilac" /><h3>Highlighted windows</h3></div>
              <div tabIndex={0} className="max-h-96 overflow-auto">
                <table className="data-table">
                  <thead><tr><th>Time</th><th>Source</th><th>Flagged by</th><th>Differs from the baseline in</th></tr></thead>
                  <tbody>
                    {flagged.slice(0, 100).map((w) => (
                      <tr key={`${w.source}-${w.start}`}>
                        <td className="ident whitespace-nowrap">{clock(w.start)}</td>
                        <td className="ident">{w.source}</td>
                        <td>
                          {w.flagged && <span className="block w-fit whitespace-nowrap rounded-md border border-violet bg-violet/15 px-2 text-xs leading-5">model, score {w.score.toFixed(2)}</span>}
                          {w.also.map((a) => <span key={a} className="muted block whitespace-nowrap text-xs leading-5">{DETECTOR[a]}</span>)}
                        </td>
                        <td>{w.differences.length === 0 ? <span className="muted">no single measure stands out</span> : w.differences.map((d) => (
                          <span key={d.feature} className="block">{d.feature} <span className="ident text-lilac">{d.value}</span>, usually <span className="ident">{d.usual}</span></span>
                        ))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
      <EvaluationPanel />
    </div>
  );
}
