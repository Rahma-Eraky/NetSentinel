import { ArrowDown, ArrowUp, ExternalLink, FileSearch, Lightbulb, Search, ShieldQuestion, Wrench } from "lucide-react";
import { useState } from "react";
import { Donut } from "../design/charts";
import { PageHeader } from "../design/layout";
import { Empty, GradeMark, LEVEL_COLOR, LevelMark, Notice } from "../design/marks";
import { GRADE_LABEL, GRADE_MEANING, LEVEL_LABEL, plural, priorityBand } from "../format";
import type { Finding, Grade, ScanDetail } from "../types";

const SEVERITIES = ["critical", "high", "medium", "low", "unassessed"] as const;
const GRADES: { key: Grade; note: string; edge: string }[] = [
  { key: "confirmed", note: "Observed by a check", edge: "border-t-ok border-solid" },
  { key: "version_match", note: "Version listed as affected", edge: "border-t-cyan border-dashed" },
  { key: "possible", note: "Weak match, verify first", edge: "border-t-muted border-dotted" },
];

function effect(value: string): number {
  return Math.min(100, Math.abs(parseFloat(value.replace(/[^\d.-]/g, "")) || 0) * 10);
}

function Investigation({ finding, onDevice }: { finding: Finding; onDevice: (assetId: number) => void }) {
  return (
    <article key={finding.id} className="enter space-y-5 p-5">
      <header className="rounded-lg border border-line border-l-4 bg-deep p-4" style={{ borderLeftColor: LEVEL_COLOR[finding.severity] }}>
        <h2 className="text-xl">{finding.title}</h2>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <span className="inline-flex items-center gap-2"><span className="muted">Severity</span><LevelMark level={finding.severity} /></span>
          <GradeMark grade={finding.grade} />
          {finding.kev && <span className="rounded-md border border-critical bg-critical/10 px-2 text-rose">Exploited in the wild (CISA KEV)</span>}
          <button className="ident text-cyan underline underline-offset-4" onClick={() => onDevice(finding.asset_id)}>
            {finding.ip}{finding.port ? ` ${finding.protocol}/${finding.port}` : ""}
          </button>
        </div>
        <p className="muted mt-2 text-sm">{GRADE_MEANING[finding.grade]}</p>
      </header>
      <section>
        <h3 className="flex items-center gap-2"><ShieldQuestion size={16} aria-hidden className="text-cyan" />What it is</h3>
        <p className="mt-1 max-w-prose">{finding.description}</p>
      </section>
      <section>
        <h3 className="flex items-center gap-2"><Lightbulb size={16} aria-hidden className="text-medium" />Why it matters</h3>
        <p className="mt-1 max-w-prose">{finding.why}</p>
        {finding.cia.length > 0 && (
          <ul aria-label="Affects" className="mt-2 flex flex-wrap gap-2 text-xs">
            {finding.cia.map((c) => <li key={c} className="rounded-md border border-edge px-2 py-0.5">Affects {c.toLowerCase()}</li>)}
          </ul>
        )}
      </section>
      <section className="rounded-lg border border-ok/40 bg-ok/8 p-4">
        <h3 className="flex items-center gap-2"><Wrench size={16} aria-hidden className="text-ok" />What to do</h3>
        <p className="mt-1 max-w-prose">{finding.remediation}</p>
        <p className="muted mt-1 text-sm">NetSentinel does not change the target. Apply the fix, then scan again and compare.</p>
      </section>
      <section>
        <h3>Priority score <span className="ident text-cyan">{finding.score === null ? "unassessed" : finding.score.toFixed(1)}</span></h3>
        <ul className="mt-2 space-y-2">
          {finding.score_parts.map((part) => (
            <li key={part.factor} className="text-sm">
              <span className="flex justify-between gap-3"><span>{part.factor}</span><span className="ident shrink-0">{part.effect}</span></span>
              <span aria-hidden className="mt-1 block h-1.5 rounded-full bg-deep"><span className="grow-x block h-full rounded-full bg-cyan/80" style={{ width: `${effect(part.effect)}%` }} /></span>
            </li>
          ))}
        </ul>
        {finding.cvss_vector && <p className="ident muted mt-2 break-all text-xs">{finding.cvss_vector}</p>}
      </section>
      <section>
        <h3 className="flex items-center gap-2"><FileSearch size={16} aria-hidden className="text-cyan" />Evidence</h3>
        <dl className="mt-2 space-y-2">
          {finding.evidence.map((e, i) => (
            <div key={i} className="rounded-md border border-line bg-deep p-3">
              <dt className="muted text-xs">{e.source}</dt>
              <dd className="ident mt-1 whitespace-pre-wrap break-all">{e.detail}</dd>
            </div>
          ))}
        </dl>
      </section>
      {finding.references.length > 0 && (
        <section>
          <h3>References</h3>
          <ul className="mt-1 space-y-1">
            {finding.cve_id && <Reference url={`https://nvd.nist.gov/vuln/detail/${encodeURIComponent(finding.cve_id)}`} />}
            {finding.references.map((url) => <Reference key={url} url={url} />)}
          </ul>
        </section>
      )}
    </article>
  );
}

function Reference({ url }: { url: string }) {
  if (!/^https?:\/\//i.test(url)) return null;
  return (
    <li>
      <a href={url} target="_blank" rel="noreferrer noopener" className="ident inline-flex items-start gap-1.5 break-all text-cyan underline underline-offset-4">
        {url}<ExternalLink size={12} aria-hidden className="mt-1 shrink-0" />
      </a>
    </li>
  );
}

type Column = "score" | "title" | "where" | "grade";
const GRADE_ORDER: Record<Grade, number> = { confirmed: 3, version_match: 2, possible: 1 };
const SORTS: Record<Column, (a: Finding, b: Finding) => number> = {
  score: (a, b) => (a.score ?? -1) - (b.score ?? -1),
  title: (a, b) => a.title.localeCompare(b.title),
  where: (a, b) => a.ip.localeCompare(b.ip, undefined, { numeric: true }) || (a.port ?? 0) - (b.port ?? 0),
  grade: (a, b) => GRADE_ORDER[a.grade] - GRADE_ORDER[b.grade],
};

interface Props {
  detail: ScanDetail;
  selected: number | null;
  onSelect: (id: number) => void;
  onDevice: (assetId: number) => void;
}

export function FindingsView({ detail, selected, onSelect, onDevice }: Props) {
  const [severity, setSeverity] = useState("");
  const [grade, setGrade] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ by: Column; up: boolean } | null>(null);
  const matching = detail.findings.filter(
    (f) => (!severity || f.severity === severity) && (!grade || f.grade === grade) && `${f.title} ${f.ip}`.toLowerCase().includes(query.toLowerCase()),
  );
  const shown = sort ? [...matching].sort((a, b) => (sort.up ? 1 : -1) * SORTS[sort.by](a, b)) : matching;
  const active = shown.find((f) => f.id === selected) ?? shown[0];
  const gaps = [...detail.coverage.failed, ...detail.coverage.unmatched];

  const heading = (by: Column, text: string) => (
    <th aria-sort={sort?.by === by ? (sort.up ? "ascending" : "descending") : undefined}>
      <button className="sort" onClick={() => setSort({ by, up: sort?.by === by ? !sort.up : by === "title" || by === "where" })}>
        {text}
        {sort?.by === by && (sort.up ? <ArrowUp size={12} aria-hidden /> : <ArrowDown size={12} aria-hidden />)}
      </button>
    </th>
  );

  return (
    <div className="flex h-full min-h-0 flex-col overflow-auto" tabIndex={0}>
      <PageHeader title="Findings" description={`Weaknesses recorded by scan ${detail.scan.id}, graded by how strong the evidence is`} />
      <section aria-label="Finding summary" className="stagger grid shrink-0 gap-2 px-4 pb-2 sm:grid-cols-3 lg:grid-cols-[minmax(17rem,1.4fr)_repeat(3,minmax(0,1fr))] lg:px-6">
        <div className="panel px-3 py-1.5 sm:col-span-3 lg:col-span-1">
          <Donut caption="findings" active={severity} onPick={setSeverity} slices={SEVERITIES.map((s) => ({ key: s, label: LEVEL_LABEL[s], color: LEVEL_COLOR[s], value: detail.findings.filter((f) => f.severity === s).length }))} />
        </div>
        {GRADES.map((g) => (
          <button key={g.key} aria-pressed={grade === g.key} onClick={() => setGrade(grade === g.key ? "" : g.key)} className={`panel lift border-t-4 px-3 py-1.5 text-left ${g.edge} ${grade === g.key ? "bg-raised ring-1 ring-cyan" : ""}`}>
            <span className="flex items-baseline gap-2"><span className="text-2xl font-semibold tabular-nums">{detail.findings.filter((f) => f.grade === g.key).length}</span><span className="font-medium">{GRADE_LABEL[g.key]}</span></span>
            <span className="muted block text-xs">{g.note}</span>
          </button>
        ))}
      </section>
      <div className="grid min-h-[38rem] flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(20rem,1fr)_minmax(22rem,1fr)] gap-3 px-4 pb-3 lg:min-h-[30rem] lg:grid-cols-[minmax(25rem,48%)_minmax(0,1fr)] lg:grid-rows-1 lg:px-6">
        <section aria-label="Findings list" className="panel flex min-h-0 flex-col overflow-hidden">
          <div className="panel-head">
            <h2>{plural(shown.length, "finding")}</h2>
            <label className="relative ml-auto">
              <Search size={14} aria-hidden className="muted absolute left-2.5 top-2.5" />
              <input className="field w-48 pl-8" type="search" aria-label="Search findings" placeholder="CVE, software, address" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <select className="field w-auto" aria-label="Filter by severity" value={severity} onChange={(e) => setSeverity(e.target.value)}>
              <option value="">All severities</option>
              {SEVERITIES.map((s) => <option key={s} value={s}>{LEVEL_LABEL[s]}</option>)}
            </select>
            <select className="field w-auto" aria-label="Filter by evidence grade" value={grade} onChange={(e) => setGrade(e.target.value)}>
              <option value="">All grades</option>
              {Object.entries(GRADE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div tabIndex={0} className="min-h-0 flex-1 overflow-auto">
            {!detail.coverage.enabled && <div className="p-3"><Notice tone="warning">CVE lookup was off for this scan. Only rule checks are listed.</Notice></div>}
            <table className="data-table">
              <thead><tr>{heading("score", "Priority")}{heading("title", "Finding")}{heading("where", "Where")}{heading("grade", "Grade")}</tr></thead>
              <tbody key={`${severity}-${grade}`} className="enter">
                {shown.map((f) => (
                  <tr key={f.id} data-selectable aria-selected={f.id === active?.id} onClick={() => onSelect(f.id)}>
                    <td><LevelMark level={priorityBand(f.score)} score={f.score} label={false} /></td>
                    <td><button className="text-left">{f.title}</button>{f.kev && <span className="mt-1 block w-fit rounded-sm border-l-2 border-critical pl-1.5 text-xs">CISA KEV</span>}</td>
                    <td className="ident whitespace-nowrap">{f.ip}{f.port ? `:${f.port}` : ""}</td>
                    <td><GradeMark grade={f.grade} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {shown.length === 0 && <p className="muted p-4">{detail.findings.length ? "No finding matches these filters." : "No findings for what was checked. That is not proof the devices are safe."}</p>}
            {gaps.length > 0 && (
              <details className="border-t border-line p-3 text-sm">
                <summary className="font-medium">{plural(gaps.length, "service")} could not be checked against NVD</summary>
                <ul className="mt-2 space-y-1">
                  {gaps.map((g, i) => (
                    <li key={i}><span className="ident">{g.where}</span> {g.software}: <span className="muted">{g.reason}</span></li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        </section>
        <div tabIndex={0} className="panel min-h-0 overflow-auto">{active ? <Investigation finding={active} onDevice={onDevice} /> : <Empty title="Nothing selected">Choose a finding to see its evidence.</Empty>}</div>
      </div>
    </div>
  );
}
