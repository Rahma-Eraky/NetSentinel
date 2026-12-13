import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { Empty, GradeMark, LevelMark, Notice } from "../design/marks";
import { GRADE_LABEL, GRADE_MEANING, LEVEL_LABEL, plural, priorityBand } from "../format";
import type { Finding, ScanDetail } from "../types";

function Investigation({ finding, onDevice }: { finding: Finding; onDevice: (assetId: number) => void }) {
  return (
    <article className="max-w-3xl space-y-5 p-4">
      <header>
        <h2 className="text-xl">{finding.title}</h2>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <span className="inline-flex items-center gap-1.5"><span className="muted">Severity</span><LevelMark level={finding.severity} /></span>
          <GradeMark grade={finding.grade} />
          {finding.kev && <span className="border border-critical px-1.5 text-critical">Exploited in the wild (CISA KEV)</span>}
          <button className="ident underline underline-offset-4" onClick={() => onDevice(finding.asset_id)}>
            {finding.ip}{finding.port ? ` ${finding.protocol}/${finding.port}` : ""}
          </button>
        </div>
        <p className="muted mt-2 text-sm">{GRADE_MEANING[finding.grade]}</p>
      </header>
      <section>
        <h3>What it is</h3>
        <p className="mt-1">{finding.description}</p>
      </section>
      <section>
        <h3>Why it matters</h3>
        <p className="mt-1">{finding.why}</p>
        {finding.cia.length > 0 && <p className="muted mt-1">Affects {finding.cia.join(", ").toLowerCase()}.</p>}
      </section>
      <section>
        <h3>What to do</h3>
        <p className="mt-1">{finding.remediation}</p>
        <p className="muted mt-1 text-sm">NetSentinel does not change the target. Apply the fix, then scan again and compare.</p>
      </section>
      <section>
        <h3>Priority score <span className="ident">{finding.score === null ? "unassessed" : finding.score.toFixed(1)}</span></h3>
        <table className="data-table mt-1">
          <tbody>
            {finding.score_parts.map((part) => (
              <tr key={part.factor}><td>{part.factor}</td><td className="ident text-right">{part.effect}</td></tr>
            ))}
          </tbody>
        </table>
        {finding.cvss_vector && <p className="ident muted mt-1 break-all text-xs">{finding.cvss_vector}</p>}
      </section>
      <section>
        <h3>Evidence</h3>
        <dl className="mt-1 space-y-2">
          {finding.evidence.map((e, i) => (
            <div key={i} className="border-l border-contour pl-3">
              <dt className="muted text-sm">{e.source}</dt>
              <dd className="ident whitespace-pre-wrap break-all">{e.detail}</dd>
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
      <a href={url} target="_blank" rel="noreferrer noopener" className="ident inline-flex items-start gap-1.5 break-all text-teal underline underline-offset-4">
        {url}<ExternalLink size={12} aria-hidden className="mt-1 shrink-0" />
      </a>
    </li>
  );
}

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
  const shown = detail.findings.filter(
    (f) => (!severity || f.severity === severity) && (!grade || f.grade === grade) && `${f.title} ${f.ip}`.toLowerCase().includes(query.toLowerCase()),
  );
  const active = shown.find((f) => f.id === selected) ?? shown[0];
  const gaps = [...detail.coverage.failed, ...detail.coverage.unmatched];

  return (
    <div className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-2 lg:grid-cols-[minmax(24rem,45%)_1fr] lg:grid-rows-1">
      <section aria-label="Findings list" className="flex min-h-0 flex-col border-b border-contour lg:border-b-0 lg:border-r">
        <div className="flex flex-wrap items-center gap-2 border-b border-contour px-3 py-2">
          <h1>{plural(shown.length, "finding")}</h1>
          <input className="field ml-auto w-44" type="search" aria-label="Search findings" placeholder="CVE, software, address" value={query} onChange={(e) => setQuery(e.target.value)} />
          <select className="field w-auto" aria-label="Filter by severity" value={severity} onChange={(e) => setSeverity(e.target.value)}>
            <option value="">All severities</option>
            {["critical", "high", "medium", "low", "unassessed"].map((s) => <option key={s} value={s}>{LEVEL_LABEL[s]}</option>)}
          </select>
          <select className="field w-auto" aria-label="Filter by evidence grade" value={grade} onChange={(e) => setGrade(e.target.value)}>
            <option value="">All grades</option>
            {Object.entries(GRADE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div tabIndex={0} className="min-h-0 flex-1 overflow-auto">
          {!detail.coverage.enabled && <div className="p-3"><Notice tone="warning">CVE lookup was off for this scan. Only rule checks are listed.</Notice></div>}
          <table className="data-table">
            <thead><tr><th>Priority</th><th>Finding</th><th>Where</th><th>Grade</th></tr></thead>
            <tbody>
              {shown.map((f) => (
                <tr key={f.id} data-selectable aria-selected={f.id === active?.id} onClick={() => onSelect(f.id)}>
                  <td><LevelMark level={priorityBand(f.score)} score={f.score} label={false} /></td>
                  <td><button className="text-left">{f.title}</button>{f.kev && <span className="mt-1 block w-fit border-l-2 border-critical pl-1.5 text-xs">CISA KEV</span>}</td>
                  <td className="ident whitespace-nowrap">{f.ip}{f.port ? `:${f.port}` : ""}</td>
                  <td><GradeMark grade={f.grade} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length === 0 && <p className="muted p-3">{detail.findings.length ? "No finding matches these filters." : "No findings for what was checked. That is not proof the devices are safe."}</p>}
          {gaps.length > 0 && (
            <details className="border-t border-contour p-3 text-sm">
              <summary className="cursor-pointer font-medium">{plural(gaps.length, "service")} could not be checked against NVD</summary>
              <ul className="mt-2 space-y-1">
                {gaps.map((g, i) => (
                  <li key={i}><span className="ident">{g.where}</span> {g.software}: <span className="muted">{g.reason}</span></li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </section>
      <div tabIndex={0} className="min-h-0 overflow-auto">{active ? <Investigation finding={active} onDevice={onDevice} /> : <Empty title="Nothing selected">Choose a finding to see its evidence.</Empty>}</div>
    </div>
  );
}
