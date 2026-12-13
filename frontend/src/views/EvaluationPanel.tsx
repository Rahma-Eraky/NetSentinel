import { FlaskConical } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { useResource } from "../api";
import { BarGroups } from "../design/charts";
import { Segmented } from "../design/layout";
import { Loading, Notice } from "../design/marks";
import { Count, EASE } from "../design/motion";
import type { DetectorResult, Evaluation, Spread } from "../types";

const NAMES = { isolation_forest: "Isolation Forest", robust_distance: "Distance from baseline", fixed_rules: "Fixed limits" } as const;
const COLORS = { isolation_forest: "#8b5cf6", robust_distance: "#20c9df", fixed_rules: "#ff7b25" } as const;
type Name = keyof typeof NAMES;
type Detectors = Record<Name, DetectorResult>;
const names = Object.keys(NAMES) as Name[];
const METRICS = [["precision", "Precision"], ["recall", "Recall"], ["f1", "F1"], ["false_positive_rate", "False alarms, lower is better"]] as const;

const percent = (value: number) => `${Math.round(value * 100)}%`;

function Value({ spread }: { spread: Spread }) {
  return (
    <>
      <span className="ident">{percent(spread.mean)}</span>
      {spread.lowest !== spread.highest && <span className="ident muted block whitespace-nowrap text-xs">{percent(spread.lowest)} to {percent(spread.highest)}</span>}
    </>
  );
}

function Matrix({ name, result }: { name: Name; result: DetectorResult }) {
  const { true_positive: tp, false_positive: fp, false_negative: fn, true_negative: tn } = result.seed_0;
  const cell = (value: number, text: string, color: string, share: number, order: number) => (
    <motion.div className="relative overflow-hidden rounded-md border border-line bg-deep p-2 text-center" initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: order * 0.08, duration: 0.35, ease: EASE }}>
      <motion.span aria-hidden className="absolute inset-x-0 bottom-0" style={{ background: color, opacity: 0.24 }} initial={{ height: 0 }} animate={{ height: `${Math.round(share * 100)}%` }} transition={{ delay: 0.2 + order * 0.08, duration: 0.8, ease: EASE }} />
      <p className="relative text-xl font-semibold tabular-nums"><Count value={value} /></p>
      <p className="relative text-xs text-text/85">{text}</p>
    </motion.div>
  );
  return (
    <div>
      <p className="mb-1 flex items-center gap-2 text-sm font-medium"><span aria-hidden className="size-2.5 rounded-sm" style={{ background: COLORS[name] }} />{NAMES[name]}</p>
      <div className="grid grid-cols-2 gap-1">
        {cell(tp, "caught", "#10b981", tp / Math.max(1, tp + fn), 0)}
        {cell(fn, "missed", "#ff365d", fn / Math.max(1, tp + fn), 1)}
        {cell(fp, "false alarms", "#ff7b25", fp / Math.max(1, fp + tn), 2)}
        {cell(tn, "correctly quiet", "#4b5563", tn / Math.max(1, fp + tn), 3)}
      </div>
    </div>
  );
}

function Results({ detectors, label }: { detectors: Detectors; label: string }) {
  const activities = Object.entries(detectors.isolation_forest.seed_0.by_kind);
  return (
    <div key={label} className="enter space-y-4">
      <div className="grid gap-x-8 gap-y-4 lg:grid-cols-2">
        {METRICS.map(([key, title]) => (
          <BarGroups
            key={key}
            max={1}
            label={`${title}, ${label}`}
            groups={[{ title, bars: names.map((n) => ({ name: NAMES[n], value: detectors[n][key].mean, low: detectors[n][key].lowest, high: detectors[n][key].highest, color: COLORS[n], text: percent(detectors[n][key].mean) })) }]}
          />
        ))}
      </div>
      <p className="muted text-xs">Bars are means over the seeds. The bracket under a bar spans the lowest to the highest seed.</p>
      <div>
        <h4 className="mb-2 font-semibold">Confusion counts, seed 0</h4>
        <div className="grid gap-3 sm:grid-cols-3">
          {names.map((n) => <Matrix key={n} name={n} result={detectors[n]} />)}
        </div>
      </div>
      <div>
        <h4 className="mb-2 font-semibold">Windows flagged, by activity</h4>
        <div tabIndex={0} className="overflow-x-auto">
          <table className="data-table">
            <thead><tr><th>Activity</th><th>Windows</th>{names.map((n) => <th key={n}>{NAMES[n]}</th>)}</tr></thead>
            <tbody>
              {activities.map(([activity, info]) => (
                <tr key={activity}>
                  <th scope="row" className="font-medium">{activity.replace(/_/g, " ")}</th>
                  <td className="ident">{info.windows}</td>
                  {names.map((n) => {
                    const detected = detectors[n].seed_0.by_kind[activity].detected;
                    const share = detected / Math.max(1, info.windows);
                    return <td key={n} className="ident" style={{ background: `color-mix(in srgb, ${activity.startsWith("normal") ? "#ff7b25" : COLORS[n]} ${Math.round(share * 42)}%, transparent)` }}>{detected}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted mt-1 text-xs">Activities beginning "normal" are legitimate traffic, so anything flagged there is a false alarm.</p>
      </div>
    </div>
  );
}

export function EvaluationPanel() {
  const { data, error } = useResource<Evaluation>("/evaluation");
  const [capture, setCapture] = useState<"second" | "first">("second");
  const [features, setFeatures] = useState<"used" | "revised">("used");
  if (error) return <Notice tone="warning">The recorded evaluation could not be loaded: {error.message}</Notice>;
  if (!data) return <Loading what="recorded evaluation" />;
  if (!data.measured) return <p className="muted p-4 text-sm">The detectors have not been measured on labelled traffic in this copy of NetSentinel.</p>;

  const second = data.holdout;
  const showSecond = capture === "second" && Boolean(second);
  const arm = second && showSecond ? second[features === "used" ? "Original" : "Improved (candidate E)"] : null;
  const detectors: Detectors = arm ? arm.detectors : data.detectors;
  const windows = arm ?? data;

  return (
    <section aria-labelledby="measured" className="border-violet/40 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <FlaskConical size={19} aria-hidden className="text-lilac" />
        <h2 id="measured">How far to trust these detectors</h2>
        <div className="ml-auto flex flex-wrap gap-2">
          {second && <Segmented label="Evaluation capture" value={capture} onChange={setCapture} items={[["second", "Second capture"], ["first", "First capture"]]} />}
          {showSecond && <Segmented label="Feature design" value={features} onChange={setFeatures} items={[["used", "In use"], ["revised", "Revised, not adopted"]]} />}
        </div>
      </div>
      <p className="muted mt-2 max-w-3xl text-sm">
        {showSecond ? "Second capture, with variations not seen before, including busy but legitimate traffic" : "First capture"}: controlled traffic to one lab target,
        {" "}{windows.baseline_windows} baseline windows, then {windows.test_windows} separate labelled windows, {windows.test_windows - windows.normal_windows} of them anomalous.
        It says nothing about other networks and was not measured on the capture open here.
      </p>
      <p className="mt-2 max-w-3xl rounded-md border border-medium/40 bg-medium/8 px-3 py-2 text-sm">
        {data.holdout ? "The Isolation Forest ranked last on both captures. On the first it raised no false alarms; on the second it did." : "The Isolation Forest ranked last on this capture."} Treat its flags as leads.
      </p>
      {!showSecond && data.posthoc && (
        <p className="mt-2 max-w-3xl border-l-2 border-medium pl-3 text-sm">
          Known flaw in the first numbers: the target's replies were mixed into the baseline. Fitting on the sensor alone, checked after seeing the results,
          raises the Isolation Forest's recall from {percent(data.detectors.isolation_forest.recall.mean)} to {percent(data.posthoc.sensor_only_baseline.detectors.isolation_forest.recall)}, still
          against {percent(data.posthoc.sensor_only_baseline.detectors.robust_distance.recall)} for distance from baseline.
        </p>
      )}
      <div className="mt-4">
        <Results detectors={detectors} label={showSecond ? `second capture, ${features}` : "first capture"} />
      </div>
      {second && (
        <details className="mt-4 rounded-md border border-line bg-deep p-3">
          <summary className="font-medium">Both feature designs side by side, and why the revision was not adopted</summary>
          <div tabIndex={0} className="mt-2 overflow-x-auto">
            <table className="data-table" aria-label="Second capture">
              <thead><tr><th>Detector</th><th>F1, in use</th><th>False alarms, in use</th><th>F1, revised</th><th>False alarms, revised</th></tr></thead>
              <tbody>
                {names.map((name) => (
                  <tr key={name}>
                    <th scope="row" className="font-medium">{NAMES[name]}</th>
                    {[second.Original, second["Improved (candidate E)"]].flatMap((design, i) => [
                      <td key={`f${i}`}><Value spread={design.detectors[name].f1} /></td>,
                      <td key={`a${i}`}><Value spread={design.detectors[name].false_positive_rate} /></td>,
                    ])}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 max-w-3xl text-sm">
            The revision gave the Isolation Forest fewer false alarms and made the distance detector weaker, so the application keeps the original design.
          </p>
        </details>
      )}
      <p className="muted mt-3 text-xs">Ranges are across {data.seeds} random seeds. Seed 0 is the one the application uses. Method: docs/evaluation/PROTOCOL.md and docs/evaluation/v2/PROTOCOL.md.</p>
    </section>
  );
}
