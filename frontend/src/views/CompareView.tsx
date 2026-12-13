import { useResource } from "../api";
import { Empty, GradeMark, LevelMark, Loading, Notice } from "../design/marks";
import { when , priorityBand } from "../format";
import type { Comparison, Finding, Scan, Space } from "../types";

interface Props {
  space: Space;
  scans: Scan[];
  pair: [number, number] | null;
  onPair: (pair: [number, number]) => void;
}

function Findings({ title, hint, items }: { title: string; hint: string; items: Finding[] }) {
  return (
    <section>
      <h3>{title} <span className="ident">{items.length}</span></h3>
      <p className="muted text-sm">{hint}</p>
      <ul className="mt-2 divide-y divide-contour/60 text-sm">
        {items.map((f) => (
          <li key={`${f.asset_id}-${f.key}`} className="flex flex-wrap items-center gap-3 py-1.5">
            <LevelMark level={priorityBand(f.score)} score={f.score} label={false} />
            <span className="ident">{f.ip}</span>
            <span className="min-w-0 flex-1">{f.title}</span>
            <GradeMark grade={f.grade} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function CompareView({ space, scans, pair, onPair }: Props) {
  const done = scans.filter((s) => s.status === "completed").sort((a, b) => a.id - b.id);
  const examined = done.filter((s) => s.profile !== "discovery");
  const usual = examined.length > 1 ? examined : done;
  const chosen: [number, number] | null = pair ?? (usual.length > 1 ? [usual[0].id, usual[usual.length - 1].id] : null);
  const valid = chosen && chosen[0] < chosen[1];
  const result = useResource<Comparison>(valid ? `/${space}/compare?before=${chosen[0]}&after=${chosen[1]}` : null);

  if (!chosen) return <Empty title="Two scans are needed">Fix something on a lab machine, scan again, then compare the two assessments here.</Empty>;

  const picker = (label: string, index: 0 | 1) => (
    <label className="flex items-center gap-2 text-sm">
      {label}
      <select className="field w-auto" value={chosen[index]} onChange={(e) => onPair(index === 0 ? [Number(e.target.value), chosen[1]] : [chosen[0], Number(e.target.value)])}>
        {done.map((s) => <option key={s.id} value={s.id}>Scan {s.id}, {s.profile}, {when(s.finished_at)}</option>)}
      </select>
    </label>
  );
  const data = result.data;
  const rows = data
    ? ([["Devices observed", "hosts"], ["Devices enumerated", "enumerated"], ["Open ports", "open_ports"], ["Findings", "findings"]] as const).map(
        ([label, key]) => ({ label, before: data.before.exposure[key], after: data.after.exposure[key] }),
      )
    : [];
  const peak = Math.max(1, ...rows.flatMap((r) => [r.before, r.after]));

  return (
    <div tabIndex={0} className="h-full overflow-auto">
      <div className="flex flex-wrap items-center gap-4 border-b border-contour px-4 py-2">
        <h1>Before and after</h1>
        {picker("Before", 0)}
        {picker("After", 1)}
      </div>
      <div className="max-w-4xl space-y-6 p-4">
        {!valid && <Notice tone="warning">Choose an earlier scan for Before and a later one for After.</Notice>}
        {result.error && <Notice tone="error">{result.error.message}</Notice>}
        {result.loading && <Loading what="comparison" />}
        {data && (
          <>
            {(data.before.exposure.enumerated === 0 || data.after.exposure.enumerated === 0) && (
              <Notice tone="warning" title="One of these scans examined no ports">
                Zeros for that scan mean not examined, not absent. Compare two Standard or Full scans to see what changed.
              </Notice>
            )}
            <table className="data-table" aria-label="Exposure">
              <thead><tr><th>Exposure</th><th>Before, scan {data.before.id}</th><th>After, scan {data.after.id}</th></tr></thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.label}>
                    <td>{row.label}</td>
                    {[row.before, row.after].map((value, i) => (
                      <td key={i}>
                        <span className="flex items-center gap-2">
                          <span className="ident w-8">{value}</span>
                          <span aria-hidden className={`h-2.5 max-sm:hidden ${i ? "bg-teal" : "bg-pencil"}`} style={{ width: `${(value / peak) * 12}rem` }} />
                        </span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <section className="grid gap-4 sm:grid-cols-2">
              {[["Ports closed", data.ports_closed], ["Ports opened", data.ports_opened]].map(([title, list]) => (
                <div key={title as string}>
                  <h3>{title as string}</h3>
                  <ul className="ident mt-1">
                    {(list as Comparison["ports_opened"]).map((p) => <li key={`${p.ip}${p.port}`}>{p.ip} {p.port}</li>)}
                    {(list as Comparison["ports_opened"]).length === 0 && <li className="muted">none</li>}
                  </ul>
                </div>
              ))}
            </section>
            <Findings title="Resolved" hint="Present before, and rechecked and gone after." items={data.resolved} />
            <Findings title="Introduced" hint="Absent before, present after." items={data.introduced} />
            <Findings title="Still present" hint="Found in both scans." items={data.persisting} />
            {data.unverified.length > 0 && <Findings title="Not rechecked" hint="Missing from the later scan only because it did not cover the device, port or lookup. Not counted as fixed." items={data.unverified} />}
          </>
        )}
      </div>
    </div>
  );
}
