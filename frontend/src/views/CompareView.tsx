import { ArrowRight, DoorClosed, DoorOpen, GitCompare, Minus, TrendingDown, TrendingUp } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { useResource } from "../api";
import { BarGroups } from "../design/charts";
import { PageHeader } from "../design/layout";
import { Empty, GradeMark, LEVEL_COLOR, LevelMark, Loading, Notice } from "../design/marks";
import { Collapse, Count, EASE, Swap } from "../design/motion";
import { Select } from "../design/select";
import { LEVEL_LABEL, plural, priorityBand, when } from "../format";
import type { Comparison, Scan, Space } from "../types";

interface Props {
  space: Space;
  scans: Scan[];
  pair: [number, number] | null;
  onPair: (pair: [number, number]) => void;
}

const SHOWN = 25;

type Outcome = "resolved" | "introduced" | "persisting" | "unverified";
const OUTCOMES: { key: Outcome; title: string; hint: string; color: string }[] = [
  { key: "resolved", title: "Resolved", hint: "Present before, and rechecked and gone after.", color: "#10b981" },
  { key: "introduced", title: "Newly observed", hint: "Absent before, present after.", color: "#ff7b25" },
  { key: "persisting", title: "Still present", hint: "Found in both scans.", color: "#94a3b8" },
  { key: "unverified", title: "Not rechecked", hint: "Missing from the later scan only because it did not cover the device, port or lookup. Not counted as fixed.", color: "#eab308" },
];

function Outcomes({ data }: { data: Comparison }) {
  const shownOutcomes = OUTCOMES.filter((o) => o.key !== "unverified" || data.unverified.length > 0);
  const [chosen, setChosen] = useState<Outcome>(() => shownOutcomes.find((o) => data[o.key].length > 0)?.key ?? "resolved");
  const [all, setAll] = useState(false);
  const active = shownOutcomes.find((o) => o.key === chosen) ?? shownOutcomes[0];
  const items = data[active.key];
  const total = Math.max(1, shownOutcomes.reduce((sum, o) => sum + data[o.key].length, 0));
  return (
    <section className="space-y-3">
      <div className="panel px-4 pb-2 pt-4">
        <div aria-hidden className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-ink">
          {shownOutcomes.map((o) => data[o.key].length > 0 && (
            <motion.span key={o.key} className="h-full cursor-pointer" onClick={() => { setChosen(o.key); setAll(false); }} style={{ background: o.color, minWidth: "0.5rem" }} initial={{ width: 0 }} animate={{ width: `${(data[o.key].length / total) * 100}%`, opacity: active.key === o.key ? 1 : 0.38 }} transition={{ duration: 0.8, ease: EASE }} />
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-x-2">
          {shownOutcomes.map((o) => (
            <h2 key={o.key} className="flex flex-1 basis-32">
              <button aria-pressed={active.key === o.key} onClick={() => { setChosen(o.key); setAll(false); }} className={`relative w-full rounded-md px-2 py-2 text-left transition-colors hover:bg-raised ${active.key === o.key ? "bg-raised" : ""}`}>
                <span className="block text-3xl font-medium tabular-nums" style={{ color: o.color }}><Count value={data[o.key].length} /></span>
                {" "}
                <span className="muted block text-xs font-medium">{o.title}</span>
                {active.key === o.key && <motion.span layoutId="outcome" aria-hidden className="absolute inset-x-2 bottom-0 h-0.5 rounded-full" style={{ background: o.color }} transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
              </button>
            </h2>
          ))}
        </div>
      </div>
      <Swap id={active.key} className="panel px-4 py-3">
        <p className="muted text-sm">{active.hint}</p>
        {items.length === 0 && <p className="muted mt-2 text-sm">None.</p>}
        <ul className="stagger mt-2 divide-y divide-line/70 text-sm">
          {items.slice(0, all ? undefined : SHOWN).map((f) => (
            <li key={`${f.asset_id}-${f.key}`} className="flex flex-wrap items-center gap-3 py-2">
              <LevelMark level={priorityBand(f.score)} score={f.score} label={false} />
              <span className="ident muted">{f.ip}</span>
              <span className="min-w-0 flex-1 basis-48">{f.title}</span>
              <GradeMark grade={f.grade} />
            </li>
          ))}
        </ul>
        {items.length > SHOWN && <button className="btn mt-2" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${items.length}`}</button>}
      </Swap>
    </section>
  );
}

function Exposure({ data, rows }: { data: Comparison; rows: { label: string; before: number; after: number }[] }) {
  return (
    <section className="panel overflow-hidden">
      <div tabIndex={0} className="overflow-x-auto">
        <table className="data-table" aria-label="Exposure">
          <thead><tr><th>Exposure</th><th>Before, scan {data.before.id}</th><th>After, scan {data.after.id}</th><th>Difference</th></tr></thead>
          <tbody>
            {rows.map((row) => {
              const peak = Math.max(1, row.before, row.after);
              const delta = row.after - row.before;
              const Icon = delta > 0 ? TrendingUp : delta < 0 ? TrendingDown : Minus;
              return (
                <tr key={row.label}>
                  <td className="font-medium">{row.label}</td>
                  {([["before", row.before, "#4b5563"], ["after", row.after, "#20c9df"]] as const).map(([key, value, color]) => (
                    <td key={key} className="w-[30%] min-w-32">
                      <span className="flex items-center gap-3">
                        <span className="w-9 text-xl font-medium tabular-nums"><Count value={value} /></span>
                        <span aria-hidden className="h-1.5 flex-1 rounded-full bg-ink"><motion.span className="block h-full rounded-full" style={{ background: color }} initial={{ width: 0 }} animate={{ width: `${(value / peak) * 100}%` }} transition={{ duration: 0.8, ease: EASE }} /></span>
                      </span>
                    </td>
                  ))}
                  <td className={`whitespace-nowrap ${delta > 0 ? "text-high" : delta < 0 ? "text-cyan" : "muted"}`}>
                    <motion.span key={delta} className="flex items-center gap-1.5 font-medium" initial={{ opacity: 0, y: delta > 0 ? 8 : delta < 0 ? -8 : 0 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, delay: 0.3, ease: EASE }}>
                      <Icon size={16} aria-hidden />{delta > 0 ? `+${delta}` : delta}
                      <span className="text-xs font-normal">{delta > 0 ? "more" : delta < 0 ? "fewer" : "no change"}</span>
                    </motion.span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Ports({ title, items, icon: Icon, tint }: { title: string; items: Comparison["ports_opened"]; icon: typeof DoorOpen; tint: string }) {
  return (
    <section className="panel px-4 py-3">
      <h3 className="flex items-center gap-2 !text-sm"><Icon size={16} aria-hidden className={tint} />{title} <span className="ident">{items.length}</span></h3>
      <ul className="ident stagger mt-2 flex flex-wrap gap-2">
        {items.map((p) => <li key={`${p.ip}${p.port}`} className="rounded-md border border-line bg-ink px-2 py-0.5">{p.ip} {p.port}</li>)}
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
    <div className="flex items-center gap-2 text-sm">
      <span className="muted">{label}</span>
      <Select label={label} className="!w-auto max-w-[19rem]" value={String(chosen[index])} onChange={(v) => onPair(index === 0 ? [Number(v), chosen[1]] : [chosen[0], Number(v)])} options={done.map((s) => ({ value: String(s.id), label: `Scan ${s.id}, ${s.profile}, ${when(s.finished_at)}` }))} />
    </div>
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
    <div>
      <PageHeader title="Before and after">
        {picker("Before", 0)}
        <ArrowRight size={16} aria-hidden className="text-cyan max-sm:hidden" />
        {picker("After", 1)}
      </PageHeader>
      <div className="space-y-3 px-4 pb-6 lg:px-6">
        {!valid && <Notice tone="warning">Choose an earlier scan for Before and a later one for After.</Notice>}
        {result.error && <Notice tone="error">{result.error.message}</Notice>}
        {result.loading && <Loading what="comparison" />}
        {data && (
          <Swap id={`${data.before.id}-${data.after.id}`} className="space-y-3">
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
            <Exposure data={data} rows={rows} />
            <Outcomes data={data} />
            <div className="panel divide-y divide-line px-4">
              <Collapse heading="h2" title={<span className="text-sm">Findings by severity</span>}>
                {severities.length ? (
                  <BarGroups
                    label="Findings by severity, before and after"
                    groups={severities.map((s) => ({
                      title: LEVEL_LABEL[s],
                      bars: [
                        { name: `Before, scan ${data.before.id}`, value: data.before.exposure.severities[s] ?? 0, color: "#4b5563" },
                        { name: `After, scan ${data.after.id}`, value: data.after.exposure.severities[s] ?? 0, color: LEVEL_COLOR[s] },
                      ],
                    }))}
                  />
                ) : <p className="muted text-sm">Neither scan recorded a finding.</p>}
              </Collapse>
              <Collapse heading="h2" title={<span className="text-sm">Ports and devices</span>} meta={`${data.ports_closed.length} closed, ${data.ports_opened.length} opened`}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Ports title="Ports closed" items={data.ports_closed} icon={DoorClosed} tint="text-ok" />
                  <Ports title="Ports opened" items={data.ports_opened} icon={DoorOpen} tint="text-high" />
                </div>
                {data.hosts_added.length > 0 && <p className="mt-3 text-sm">{plural(data.hosts_added.length, "address", "addresses")} only in the later scan: <span className="ident">{data.hosts_added.join(" ")}</span></p>}
                {data.hosts_not_observed.length > 0 && <p className="mt-2 text-sm">Not observed in the later scan: <span className="ident">{data.hosts_not_observed.join(" ")}</span>. Silence is not proof of removal.</p>}
              </Collapse>
            </div>
          </Swap>
        )}
      </div>
    </div>
  );
}
