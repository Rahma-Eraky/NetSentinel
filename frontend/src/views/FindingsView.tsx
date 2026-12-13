import { ArrowDown, ArrowUp, ExternalLink, FileSearch, Lightbulb, Search, ShieldQuestion, Wrench } from "lucide-react";
import { motion } from "motion/react";
import { useState, type ReactNode } from "react";
import { PageHeader, Segmented } from "../design/layout";
import { Donut } from "../design/charts";
import { Collapse, Count, Drawer, EASE } from "../design/motion";
import { GradeMark, LEVEL_COLOR, LevelMark, Notice } from "../design/marks";
import { GRADE_LABEL, GRADE_MEANING, LEVEL_LABEL, plural, priorityBand } from "../format";
import type { Finding, Grade, Port, ScanDetail } from "../types";

const SEVERITIES = ["critical", "high", "medium", "low", "unassessed"] as const;
const GRADES = ["confirmed", "version_match", "possible"] as const;
const GRADE_COLOR = { confirmed: "#10b981", version_match: "#20c9df", possible: "#64748b" };
const PAGE = 30;

function effect(value: string): number {
  return Math.min(100, Math.abs(parseFloat(value.replace(/[^\d.-]/g, "")) || 0) * 10);
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 bg-surface px-3 py-2">
      <dt className="muted text-xs">{label}</dt>
      <dd className="ident mt-0.5 break-words">{children}</dd>
    </div>
  );
}

function Investigation({ finding, port, onDevice }: { finding: Finding; port?: Port; onDevice: (assetId: number) => void }) {
  return (
    <article key={finding.id} className="stagger space-y-4 p-5">
      <header>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
          <LevelMark level={finding.severity} />
          <GradeMark grade={finding.grade} />
          {finding.kev && <span className="chip border-critical bg-critical/10 text-rose">Exploited in the wild (CISA KEV)</span>}
        </div>
        <h2 className="mt-3 !text-xl">{finding.title}</h2>
        <button className="ident mt-1 text-cyan underline underline-offset-4" onClick={() => onDevice(finding.asset_id)}>
          {finding.ip}{finding.port ? ` ${finding.protocol}/${finding.port}` : ""}
        </button>
        <p className="muted mt-2 text-sm">{GRADE_MEANING[finding.grade]}</p>
      </header>
      <section>
        <h3>Affected service</h3>
        <dl className="mt-1.5 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-4">
          <Fact label="Port">{finding.port ? `${finding.protocol}/${finding.port}` : "whole device"}</Fact>
          <Fact label="Service">{port?.service ?? "not identified"}</Fact>
          <div className="col-span-2 min-w-0 bg-surface px-3 py-2">
            <dt className="muted text-xs">Software</dt>
            <dd className="ident mt-0.5 break-words">{[port?.product, port?.version, port?.extra_info].filter(Boolean).join(" ") || "not identified"}</dd>
          </div>
          {finding.cve_id && (
            <>
              <Fact label="CVE">{finding.cve_id}</Fact>
              <Fact label="CVSS">{finding.cvss === null ? "not scored" : finding.cvss.toFixed(1)}</Fact>
              <Fact label="Scored by">{finding.cvss_source ?? "not recorded"}</Fact>
              <Fact label="Priority">{finding.score === null ? "unassessed" : finding.score.toFixed(1)}</Fact>
            </>
          )}
        </dl>
      </section>
      <section>
        <h3 className="flex items-center gap-2"><Lightbulb size={16} aria-hidden className="text-medium" />Why it matters</h3>
        <p className="mt-1 text-sm">{finding.why}</p>
        {finding.cia.length > 0 && (
          <ul aria-label="Affects" className="mt-2 flex flex-wrap gap-2 text-xs">
            {finding.cia.map((c) => <li key={c} className="chip border-line">Affects {c.toLowerCase()}</li>)}
          </ul>
        )}
      </section>
      <section className="rounded-lg border-l-2 border-ok bg-ok/8 p-4">
        <h3 className="flex items-center gap-2"><Wrench size={16} aria-hidden className="text-ok" />What to do</h3>
        <p className="mt-1 text-sm">{finding.remediation}</p>
        <p className="muted mt-1 text-xs">NetSentinel does not change the target. Apply the fix, then scan again and compare.</p>
      </section>
      <div className="divide-y divide-line border-y border-line">
        <Collapse title={<span className="flex items-center gap-2"><ShieldQuestion size={16} aria-hidden className="text-cyan" />What it is</span>}>
          <p className="text-sm">{finding.description}</p>
        </Collapse>
        <Collapse open title={<span className="flex items-center gap-2"><FileSearch size={16} aria-hidden className="text-cyan" />Evidence</span>}>
          <dl className="space-y-2">
            {finding.evidence.map((e, i) => (
              <div key={i} className="rounded-md border border-line bg-ink p-3">
                <dt className="muted text-xs">{e.source}</dt>
                <dd className="ident mt-1 whitespace-pre-wrap break-all">{e.detail}</dd>
              </div>
            ))}
          </dl>
        </Collapse>
        <Collapse title="Priority score" meta={finding.score === null ? "unassessed" : finding.score.toFixed(1)}>
          <ul className="space-y-2">
            {finding.score_parts.map((part) => (
              <li key={part.factor} className="text-sm">
                <span className="flex justify-between gap-3"><span>{part.factor}</span><span className="ident shrink-0">{part.effect}</span></span>
                <span aria-hidden className="mt-1 block h-1.5 rounded-full bg-ink"><span className="grow-x block h-full rounded-full bg-cyan/80" style={{ width: `${effect(part.effect)}%` }} /></span>
              </li>
            ))}
          </ul>
          {finding.cvss_vector && <p className="ident muted mt-2 break-all !text-xs">{finding.cvss_vector}</p>}
        </Collapse>
        {finding.references.length > 0 && (
          <Collapse title="References" meta={finding.references.length + (finding.cve_id ? 1 : 0)}>
            <ul className="space-y-1">
              {finding.cve_id && <Reference url={`https://nvd.nist.gov/vuln/detail/${encodeURIComponent(finding.cve_id)}`} />}
              {finding.references.map((url) => <Reference key={url} url={url} />)}
            </ul>
          </Collapse>
        )}
      </div>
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
  onSelect: (id: number | null) => void;
  onDevice: (assetId: number) => void;
  sources?: ReactNode;
}

export function FindingsView({ detail, selected, onSelect, onDevice, sources }: Props) {
  const [severity, setSeverity] = useState("");
  const [grade, setGrade] = useState("");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [sort, setSort] = useState<{ by: Column; up: boolean } | null>(null);
  const matching = detail.findings.filter(
    (f) => (!severity || f.severity === severity) && (!grade || f.grade === grade) && `${f.title} ${f.ip}`.toLowerCase().includes(query.toLowerCase()),
  );
  const shown = sort ? [...matching].sort((a, b) => (sort.up ? 1 : -1) * SORTS[sort.by](a, b)) : matching;
  const active = detail.findings.find((f) => f.id === selected);
  const gaps = [...detail.coverage.failed, ...detail.coverage.unmatched];
  const total = detail.findings.length;
  const examined = total > 0 || detail.hosts.some((h) => h.enumerated);

  const pick = (value: string) => {
    setSeverity(value);
    setLimit(PAGE);
  };
  const service = active && detail.hosts.find((h) => h.asset_id === active.asset_id)?.ports.find((p) => p.port === active.port && p.protocol === active.protocol);

  const heading = (by: Column, text: string) => (
    <th aria-sort={sort?.by === by ? (sort.up ? "ascending" : "descending") : undefined}>
      <button className="sort" onClick={() => setSort({ by, up: sort?.by === by ? !sort.up : by === "title" || by === "where" })}>
        {text}
        {sort?.by === by && (sort.up ? <ArrowUp size={12} aria-hidden /> : <ArrowDown size={12} aria-hidden />)}
      </button>
    </th>
  );

  return (
    <div>
      <PageHeader title="Findings" description={`Scan ${detail.scan.id}`}>{sources}</PageHeader>
      <div className="space-y-3 px-4 pb-6 lg:px-6">
        <section aria-label="Finding summary" className="panel flex flex-wrap items-center gap-x-7 gap-y-4 px-5 py-4">
          {examined ? (
            <Donut className="size-32 max-sm:mx-auto" caption="findings" active={severity} onPick={pick} slices={SEVERITIES.map((key) => ({ key, label: LEVEL_LABEL[key], value: detail.findings.filter((f) => f.severity === key).length, color: LEVEL_COLOR[key] }))} />
          ) : (
            <p className="muted text-lg">not checked</p>
          )}
          <ul aria-label="By severity" className="min-w-0 flex-1 basis-60">
            {SEVERITIES.map((key, index) => {
              const count = detail.findings.filter((f) => f.severity === key).length;
              const on = severity === key;
              return (
                <motion.li key={key} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: index * 0.05, duration: 0.35, ease: EASE }}>
                  <button aria-pressed={on} onClick={() => pick(on ? "" : key)} className={`group grid w-full grid-cols-[6rem_1fr_2.5rem] items-center gap-3 rounded-md px-2 py-0.5 text-left text-sm transition-colors hover:bg-raised ${on ? "bg-raised" : ""}`}>
                    <span className={on ? "text-text" : "muted group-hover:text-text"}>{LEVEL_LABEL[key]}</span>
                    <span aria-hidden className="h-1.5 rounded-full bg-ink">
                      <motion.span className="block h-full rounded-full" style={{ background: LEVEL_COLOR[key], boxShadow: on ? `0 0 10px ${LEVEL_COLOR[key]}` : undefined }} initial={{ width: 0 }} animate={{ width: `${total ? (count / total) * 100 : 0}%` }} transition={{ duration: 0.9, ease: EASE, delay: 0.1 + index * 0.05 }} />
                    </span>
                    <span className="ident text-right">{examined ? <Count value={count} /> : "n/a"}</span>
                  </button>
                </motion.li>
              );
            })}
          </ul>
          <div className="min-w-0 flex-1 basis-[23rem]">
            <p className="muted text-xs">How strong the evidence is</p>
            <div aria-hidden className="mt-2 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-ink">
              {GRADES.map((g) => {
                const count = detail.findings.filter((f) => f.grade === g).length;
                return count > 0 && <motion.span key={g} className="h-full" style={{ background: GRADE_COLOR[g], opacity: grade && grade !== g ? 0.3 : 1 }} initial={{ width: 0 }} animate={{ width: `${(count / total) * 100}%` }} transition={{ duration: 0.9, ease: EASE, delay: 0.2 }} />;
              })}
            </div>
            <div className="mt-2 [&>div]:flex-wrap">
              <Segmented label="Filter by evidence grade" value={grade} onChange={(v) => { setGrade(v); setLimit(PAGE); }} items={[["", "All"], ...GRADES.map((g) => [g, GRADE_LABEL[g], undefined, detail.findings.filter((f) => f.grade === g).length] as [string, string, undefined, number])]} />
            </div>
          </div>
        </section>

        {!detail.coverage.enabled && <Notice tone="warning">CVE lookup was off for this scan. Only rule checks are listed.</Notice>}

        <section aria-label="Findings list" className="panel overflow-hidden">
          <div className="panel-head">
            <h2 className="mr-1 !text-base">{plural(shown.length, "finding")}</h2>
            {(severity || grade || query) && (
              <button className="chip border-edge text-muted transition-colors hover:border-cyan/60 hover:text-text" onClick={() => { pick(""); setGrade(""); setQuery(""); }}>Clear filters</button>
            )}
            <label className="relative ml-auto">
              <Search size={14} aria-hidden className="muted absolute left-3 top-2.5" />
              <input className="field w-60 pl-8" type="search" aria-label="Search findings" placeholder="CVE, software, address" value={query} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} />
            </label>
          </div>
          <div tabIndex={0} className="overflow-x-auto">
            <table className="data-table">
              <thead><tr>{heading("score", "Priority")}{heading("title", "Finding")}{heading("where", "Where")}{heading("grade", "Grade")}</tr></thead>
              <tbody key={`${severity}-${grade}-${sort?.by}-${sort?.up}`} className="stagger">
                {shown.slice(0, limit).map((f) => (
                  <tr key={f.id} data-selectable aria-selected={f.id === selected} onClick={() => onSelect(f.id)}>
                    <td className="w-px"><LevelMark level={priorityBand(f.score)} score={f.score} label={false} /></td>
                    <td><button className="text-left font-medium">{f.title}</button>{f.kev && <span className="chip ml-2 border-critical/70 text-rose">CISA KEV</span>}</td>
                    <td className="ident muted whitespace-nowrap">{f.ip}{f.port ? `:${f.port}` : ""}</td>
                    <td className="w-px"><GradeMark grade={f.grade} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {shown.length === 0 && <p className="muted p-5">{total ? "No finding matches these filters." : "No findings for what was checked. That is not proof the devices are safe."}</p>}
          {shown.length > limit && (
            <div className="border-t border-line p-3 text-center">
              <button className="btn" onClick={() => setLimit(limit + PAGE)}>Show {Math.min(PAGE, shown.length - limit)} more of {shown.length - limit}</button>
            </div>
          )}
          {gaps.length > 0 && (
            <Collapse title={<span className="text-sm">{plural(gaps.length, "service")} could not be checked against NVD</span>} className="border-t border-line px-4">
              <ul className="space-y-1 text-sm">
                {gaps.map((g, i) => (
                  <li key={i}><span className="ident">{g.where}</span> {g.software}: <span className="muted">{g.reason}</span></li>
                ))}
              </ul>
            </Collapse>
          )}
        </section>
      </div>
      <Drawer open={Boolean(active)} onClose={() => onSelect(null)} label="Finding details">
        {active && <Investigation key={active.id} finding={active} port={service || undefined} onDevice={onDevice} />}
      </Drawer>
    </div>
  );
}
