import { ArrowRight, DoorClosed, DoorOpen, GitCompare, Minus, TrendingDown, TrendingUp } from "lucide-react";
import { useState } from "react";
import { useResource } from "../api";
import { BarGroups } from "../design/charts";
import { PageHeader } from "../design/layout";
import { Empty, GradeMark, LEVEL_COLOR, LevelMark, Loading, Notice } from "../design/marks";
import { useCountUp } from "../design/motion";
import { LEVEL_LABEL, plural, priorityBand, when } from "../format";
import type { Comparison, Finding, Scan, Space } from "../types";

interface Props {
  space: Space;
  scans: Scan[];
  pair: [number, number] | null;
  onPair: (pair: [number, number]) => void;
}

const SHOWN = 25;

function Findings({ title, hint, items, edge }: { title: string; hint: string; items: Finding[]; edge: string }) {
  const [all, setAll] = useState(false);
  return (
    <section className={`panel border-t-4 p-4 ${edge}`}>
      <h3>{title} <span className="ident">{items.length}</span></h3>
      <p className="muted text-sm">{hint}</p>
      {items.length > 0 && (
        <details className="mt-2" open={items.length <= 8}>
          <summary className="text-sm font-medium">List them</summary>
          <ul className="enter mt-2 divide-y divide-line/70 text-sm">
            {items.slice(0, all ? undefined : SHOWN).map((f) => (
              <li key={`${f.asset_id}-${f.key}`} className="flex flex-wrap items-center gap-3 py-2">
                <LevelMark level={priorityBand(f.score)} score={f.score} label={false} />
                <span className="ident">{f.ip}</span>
                <span className="min-w-0 flex-1 basis-40">{f.title}</span>
                <GradeMark grade={f.grade} />
              </li>
            ))}
          </ul>
          {items.length > SHOWN && <button className="btn mt-2" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${items.length}`}</button>}
        </details>
      )}
    </section>
  );
}

function Summary({ label, before, after }: { label: string; before: number; after: number }) {
  const value = useCountUp(after);
  const delta = after - before;
  const Icon = delta > 0 ? TrendingUp : delta < 0 ? TrendingDown : Minus;
  return (
    <div className="panel lift p-4">
      <p className="muted text-sm">{label}</p>
      <p className="mt-1 flex items-baseline gap-2">
        <span className="muted text-xl tabular-nums">{before}</span>
        <ArrowRight size={14} aria-hidden className="muted self-center" />
        <span className="text-3xl font-semibold tabular-nums">{value}</span>
      </p>
      <p className={`mt-1 flex items-center gap-1.5 text-sm ${delta > 0 ? "text-high" : delta < 0 ? "text-cyan" : "text-muted"}`}>
        <Icon size={15} aria-hidden />
        {delta === 0 ? "no difference" : `${Math.abs(delta)} ${delta > 0 ? "more" : "fewer"}`}
      </p>
    </div>
  );
}

function Ports({ title, items, icon: Icon, tint }: { title: string; items: Comparison["ports_opened"]; icon: typeof DoorOpen; tint: string }) {
  return (
    <section className="panel p-4">
      <h3 className="flex items-center gap-2"><Icon size={16} aria-hidden className={tint} />{title} <span className="ident">{items.length}</span></h3>
      <ul className="ident mt-2 flex flex-wrap gap-2">
        {items.map((p) => <li key={`${p.ip}${p.port}`} className="rounded-md border border-edge bg-deep px-2 py-1">{p.ip} {p.port}</li>)}
        {items.length === 0 && <li className="muted">none</li>}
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

  if (!chosen) return <Empty title="Two scans are needed" icon={GitCompare}>Fix something on a lab machine, scan again, then compare the two assessments here.</Empty>;

  const picker = (label: string, index: 0 | 1) => (
    <label className="flex items-center gap-2 text-sm">
      {label}
      <select className="field w-auto max-w-[20rem]" value={chosen[index]} onChange={(e) => onPair(index === 0 ? [Number(e.target.value), chosen[1]] : [chosen[0], Number(e.target.value)])}>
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
  const severities = data ? (["critical", "high", "medium", "low", "unassessed"] as const).filter((s) => data.before.exposure.severities[s] || data.after.exposure.severities[s]) : [];
  const unexamined = data && (data.before.exposure.enumerated === 0 || data.after.exposure.enumerated === 0);
  const differing = data && !unexamined && (data.before.profile !== data.after.profile || data.before.targets !== data.after.targets);

  return (
    <div tabIndex={0} className="h-full overflow-auto">
      <PageHeader title="Before and after" description="Two assessments of the same scope, side by side">
        {picker("Before", 0)}
        {picker("After", 1)}
      </PageHeader>
      <div className="max-w-6xl space-y-3 px-4 pb-6 lg:px-6">
        {!valid && <Notice tone="warning">Choose an earlier scan for Before and a later one for After.</Notice>}
        {result.error && <Notice tone="error">{result.error.message}</Notice>}
        {result.loading && <Loading what="comparison" />}
        {data && (
          <>
            {unexamined && (
              <Notice tone="warning" title="One of these scans examined no ports">
                Zeros for that scan mean not examined, not absent. Compare two Standard or Full scans to see what changed.
              </Notice>
            )}
            {differing && (
              <Notice tone="warning" title="These scans are not directly comparable">
                They used different profiles or covered a different number of targets. Differences may come from coverage, not from the network.
              </Notice>
            )}
            <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
              {rows.map((row) => <Summary key={row.label} {...row} />)}
            </div>
            <div className="grid items-start gap-3 lg:grid-cols-2">
              <section className="panel p-4">
                <h3 className="mb-3">Findings by severity</h3>
                {severities.length ? (
                  <BarGroups
                    label="Findings by severity, before and after"
                    groups={severities.map((s) => ({
                      title: LEVEL_LABEL[s],
                      bars: [
                        { name: `Before, scan ${data.before.id}`, value: data.before.exposure.severities[s] ?? 0, color: "#4b6390" },
                        { name: `After, scan ${data.after.id}`, value: data.after.exposure.severities[s] ?? 0, color: LEVEL_COLOR[s] },
                      ],
                    }))}
                  />
                ) : <p className="muted text-sm">Neither scan recorded a finding.</p>}
              </section>
              <section className="panel overflow-hidden">
                <table className="data-table" aria-label="Exposure">
                  <thead><tr><th>Exposure</th><th>Before, scan {data.before.id}</th><th>After, scan {data.after.id}</th><th>Difference</th></tr></thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.label}>
                        <td>{row.label}</td>
                        <td className="ident">{row.before}</td>
                        <td className="ident">{row.after}</td>
                        <td className="ident">{row.after - row.before > 0 ? `+${row.after - row.before}` : row.after - row.before}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Ports title="Ports closed" items={data.ports_closed} icon={DoorClosed} tint="text-ok" />
              <Ports title="Ports opened" items={data.ports_opened} icon={DoorOpen} tint="text-high" />
            </div>
            {(data.hosts_added.length > 0 || data.hosts_not_observed.length > 0) && (
              <section className="panel p-4 text-sm">
                <h3>Devices</h3>
                {data.hosts_added.length > 0 && <p className="mt-1">{plural(data.hosts_added.length, "address", "addresses")} only in the later scan: <span className="ident">{data.hosts_added.join(" ")}</span></p>}
                {data.hosts_not_observed.length > 0 && <p className="mt-1">Not observed in the later scan: <span className="ident">{data.hosts_not_observed.join(" ")}</span>. Silence is not proof of removal.</p>}
              </section>
            )}
            <div className="grid items-start gap-3 xl:grid-cols-2">
              <Findings title="Resolved" hint="Present before, and rechecked and gone after." items={data.resolved} edge="border-t-ok" />
              <Findings title="Newly observed" hint="Absent before, present after." items={data.introduced} edge="border-t-high" />
              <Findings title="Still present" hint="Found in both scans." items={data.persisting} edge="border-t-edge" />
              {data.unverified.length > 0 && <Findings title="Not rechecked" hint="Missing from the later scan only because it did not cover the device, port or lookup. Not counted as fixed." items={data.unverified} edge="border-t-medium" />}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
