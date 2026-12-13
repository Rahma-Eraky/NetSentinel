import { useResource } from "../api";
import type { Evaluation, Spread } from "../types";

const NAMES = { isolation_forest: "Isolation Forest", robust_distance: "Distance from baseline", fixed_rules: "Fixed limits" } as const;
type Name = keyof typeof NAMES;

const percent = (value: number) => `${Math.round(value * 100)}%`;

function Value({ spread }: { spread: Spread }) {
  return (
    <>
      <span className="ident">{percent(spread.mean)}</span>
      {spread.lowest !== spread.highest && <span className="ident muted block whitespace-nowrap text-xs">{percent(spread.lowest)} to {percent(spread.highest)}</span>}
    </>
  );
}

export function EvaluationPanel() {
  const { data, error } = useResource<Evaluation>("/evaluation");
  if (error) return <p className="muted text-sm">The recorded evaluation could not be loaded: {error.message}</p>;
  if (!data) return null;
  if (!data.measured) return <p className="muted border-t border-contour pt-3 text-sm">The detectors have not been measured on labelled traffic in this copy of NetSentinel.</p>;
  const names = Object.keys(NAMES) as Name[];
  const activities = Object.keys(data.detectors.isolation_forest.seed_0.by_kind);

  const second = data.holdout;

  return (
    <section aria-labelledby="measured" className="border-t border-contour pt-3">
      <h2 id="measured">How far to trust these detectors</h2>
      <p className="muted max-w-3xl text-sm">
        First capture, controlled traffic to one lab target: {data.baseline_windows} baseline windows, then {data.test_windows} separate labelled windows, {data.test_windows - data.normal_windows} of them anomalous.
        It says nothing about other networks and was not measured on the capture open here.
      </p>
      {data.posthoc && (
        <p className="mt-2 max-w-3xl border-l-2 border-medium pl-3 text-sm">
          Known flaw in these numbers: the target's replies were mixed into the baseline. Fitting on the sensor alone, checked after seeing the results,
          raises the Isolation Forest's recall from {percent(data.detectors.isolation_forest.recall.mean)} to {percent(data.posthoc.sensor_only_baseline.detectors.isolation_forest.recall)}, still
          against {percent(data.posthoc.sensor_only_baseline.detectors.robust_distance.recall)} for distance from baseline. The application still behaves as measured below.
        </p>
      )}
      <div tabIndex={0} className="mt-2 overflow-x-auto">
        <table className="data-table">
          <thead><tr><th>Detector</th><th>Precision</th><th>Recall</th><th>F1</th><th>False alarms</th><th>Caught, missed</th><th>False, correct</th></tr></thead>
          <tbody>
            {names.map((name) => {
              const d = data.detectors[name];
              return (
                <tr key={name}>
                  <th scope="row">{NAMES[name]}</th>
                  <td><Value spread={d.precision} /></td>
                  <td><Value spread={d.recall} /></td>
                  <td><Value spread={d.f1} /></td>
                  <td><Value spread={d.false_positive_rate} /></td>
                  <td className="ident whitespace-nowrap">{d.seed_0.true_positive}, {d.seed_0.false_negative}</td>
                  <td className="ident whitespace-nowrap">{d.seed_0.false_positive}, {d.seed_0.true_negative}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <h3 className="mt-3">Anomalous windows flagged, by activity</h3>
      <div tabIndex={0} className="overflow-x-auto">
        <table className="data-table">
          <thead><tr><th>Activity</th><th>Windows</th>{names.map((n) => <th key={n}>{NAMES[n]}</th>)}</tr></thead>
          <tbody>
            {activities.map((activity) => (
              <tr key={activity}>
                <th scope="row">{activity.replace(/_/g, " ")}</th>
                <td className="ident">{data.detectors.isolation_forest.seed_0.by_kind[activity].windows}</td>
                {names.map((n) => <td key={n} className="ident">{data.detectors[n].seed_0.by_kind[activity].detected}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {second && (
        <>
          <h3 className="mt-4">Second capture, with variations not seen before</h3>
          <p className="muted max-w-3xl text-sm">
            {second.Original.test_windows} labelled windows, {second.Original.test_windows - second.Original.normal_windows} of them anomalous, including busy but legitimate traffic. A revised feature
            design, fixed before the capture, was compared with the one the application uses.
          </p>
          <div tabIndex={0} className="mt-2 overflow-x-auto">
            <table className="data-table" aria-label="Second capture">
              <thead><tr><th>Detector</th><th>F1, in use</th><th>False alarms, in use</th><th>F1, revised</th><th>False alarms, revised</th></tr></thead>
              <tbody>
                {names.map((name) => (
                  <tr key={name}>
                    <th scope="row">{NAMES[name]}</th>
                    {[second.Original, second["Improved (candidate E)"]].flatMap((arm, i) => [
                      <td key={`f${i}`}><Value spread={arm.detectors[name].f1} /></td>,
                      <td key={`a${i}`}><Value spread={arm.detectors[name].false_positive_rate} /></td>,
                    ])}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 max-w-3xl text-sm">
            The revision gave the Isolation Forest fewer false alarms and made the distance detector weaker, so the application keeps the original design. The forest ranked last in both.
          </p>
        </>
      )}
      <p className="muted mt-2 text-xs">Ranges are across {data.seeds} random seeds. Counts are for seed 0, which the application uses. Method: docs/evaluation/PROTOCOL.md and docs/evaluation/v2/PROTOCOL.md.</p>
    </section>
  );
}
