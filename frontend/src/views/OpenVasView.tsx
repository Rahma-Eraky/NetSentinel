import { HOSTED } from "../hosted";
import { ChevronDown, FileUp, Trash2, Upload } from "lucide-react";
import { motion } from "motion/react";
import { useState, type ReactNode } from "react";
import { api, useResource } from "../api";
import { PageHeader } from "../design/layout";
import { Count, EASE, Reveal } from "../design/motion";
import { Select } from "../design/select";
import { venn } from "../design/venn";
import { Empty, GradeMark, LevelMark, Loading, Notice } from "../design/marks";
import { plural, priorityBand, when } from "../format";
import type { Grade, ImportedReport, ScanDetail, Space } from "../types";

type Side = "openvas" | "both" | "netsentinel";
const SIDE_COLOR: Record<Side, string> = { openvas: "#8b5cf6", both: "#10b981", netsentinel: "#20c9df" };
const PAGE = 40;

function Overlap({ report, scan }: { report: ImportedReport; scan: number }) {
  const { openvas_only: left, both, netsentinel_only: right } = report.comparison;
  const [side, setSide] = useState<Side>(both.length ? "both" : "openvas");
  const [all, setAll] = useState(false);
  const shape = venn(left.length, right.length, both.length);
  const middle = shape.height / 2;
  const groups: Record<Side, { title: string; note: string; items: { host: string; cve: string; grade?: Grade }[] }> = {
    openvas: { title: "Only in OpenVAS", note: "Its tests can see things a version banner does not show.", items: left },
    both: { title: "Reported by both", note: "Two methods point the same way. That is agreement, not proof that either is right.", items: both },
    netsentinel: { title: "Only in NetSentinel", note: "Version matches that this report does not contain. Verify before acting.", items: right },
  };
  const chosen = groups[side];
  const choose = (next: Side) => {
    setSide(next);
    setAll(false);
  };
  const circle = (key: Side, x: number, r: number, delay: number) => (
    <motion.circle cx={x} cy={middle} fill={SIDE_COLOR[key]} stroke={SIDE_COLOR[key]} strokeWidth="1.6" className="cursor-pointer" onClick={() => choose(key)} initial={{ r: 0, fillOpacity: 0 }} animate={{ r, fillOpacity: side === key ? 0.42 : 0.14 }} transition={{ duration: 0.8, delay, ease: EASE }} />
  );
  return (
    <section aria-label="CVE overlap" className="panel grid overflow-hidden lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
      <div className="p-5">
        <h2>Compared with scan {scan}</h2>
        <svg viewBox={`0 0 ${shape.width} ${shape.height}`} className="mx-auto mt-2 h-40 w-full" role="img" aria-label={`CVE overlap: ${left.length} only in OpenVAS, ${both.length} in both, ${right.length} only in NetSentinel`}>
          {circle("openvas", shape.left.x, shape.left.r, 0)}
          {circle("netsentinel", shape.right.x, shape.right.r, 0.12)}
          {both.length > 0 && (
            <>
              <defs><clipPath id="shared"><circle cx={shape.left.x} cy={middle} r={shape.left.r} /></clipPath></defs>
              <motion.circle cx={shape.right.x} cy={middle} r={shape.right.r} clipPath="url(#shared)" fill={SIDE_COLOR.both} stroke={SIDE_COLOR.both} strokeWidth="3" className="cursor-pointer" onClick={() => choose("both")} initial={{ opacity: 0 }} animate={{ opacity: side === "both" ? 1 : 0.8 }} transition={{ duration: 0.5, delay: 0.7 }} />
            </>
          )}
        </svg>
        <div role="group" aria-label="Show CVEs" className="mt-3 grid grid-cols-3 gap-2">
          {(Object.keys(groups) as Side[]).map((key) => (
            <button key={key} aria-pressed={side === key} onClick={() => choose(key)} className={`rounded-md border-b-2 px-2 py-1.5 text-left transition-colors hover:bg-raised ${side === key ? "bg-raised" : "border-transparent"}`} style={side === key ? { borderColor: SIDE_COLOR[key] } : undefined}>
              <span className="block text-2xl font-medium tabular-nums" style={{ color: SIDE_COLOR[key] }}><Count value={groups[key].items.length} /></span>
              <span className="muted block text-xs">{groups[key].title}</span>
            </button>
          ))}
        </div>
        <p className="muted mt-3 text-xs">Distinct CVEs per host. Circle areas follow the counts. Agreement between scanners does not measure which one is accurate.</p>
      </div>
      <div className="flex min-h-0 flex-col border-line bg-deep p-4 max-lg:border-t lg:border-l">
        <h3>{chosen.title}</h3>
        <p className="muted text-xs">{chosen.note}</p>
        <ul key={side} tabIndex={0} aria-label={chosen.title} className="stagger mt-2 max-h-72 space-y-0.5 overflow-auto">
          {chosen.items.slice(0, all ? undefined : PAGE).map((i) => (
            <li key={`${i.host}${i.cve}`} className="flex flex-wrap items-center gap-3 rounded-md px-2 py-1 transition-colors hover:bg-raised">
              <a className="ident text-cyan underline-offset-4 hover:underline" href={`https://nvd.nist.gov/vuln/detail/${encodeURIComponent(i.cve)}`} target="_blank" rel="noreferrer noopener">{i.cve}</a>
              <span className="ident muted">{i.host}</span>
              {i.grade && <span className="ml-auto"><GradeMark grade={i.grade} /></span>}
            </li>
          ))}
          {chosen.items.length === 0 && <li className="muted px-2 py-1 text-sm">None.</li>}
        </ul>
        {chosen.items.length > PAGE && <button className="btn mt-2 self-start" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${chosen.items.length}`}</button>}
      </div>
    </section>
  );
}

function Results({ report }: { report: ImportedReport }) {
  const [open, setOpen] = useState<number | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const results = report.results.slice(0, 300);
  return (
    <section className="panel overflow-hidden">
      <div className="panel-head"><h2>{plural(report.results.length, "OpenVAS result")}</h2></div>
      <div tabIndex={0} className="overflow-x-auto">
        <table className="data-table">
          <thead><tr><th>Severity</th><th>Result</th><th>Where</th><th>Detection quality</th></tr></thead>
          <tbody className="stagger">
            {results.slice(0, limit).map((r, i) => (
              <tr key={i} data-selectable onClick={() => setOpen(open === i ? null : i)}>
                <td className="w-px align-top">
                  {r.severity === null ? <span className="chip border-edge text-muted">{r.threat}</span> : <LevelMark level={priorityBand(r.severity)} score={r.severity} label={false} />}
                </td>
                <td>
                  <button className="flex w-full items-center gap-2 text-left font-medium" aria-expanded={open === i} onClick={(e) => { e.stopPropagation(); setOpen(open === i ? null : i); }}>
                    <span className="min-w-0 flex-1">{r.name}</span>
                    <ChevronDown size={14} aria-hidden className={`muted shrink-0 transition-transform duration-300 ${open === i ? "rotate-180" : ""}`} />
                  </button>
                  <Reveal open={open === i}>
                    <div className="space-y-2 pt-2 text-sm">
                      {r.description && <p className="muted">{r.description}</p>}
                      {r.solution && <p className="border-l-2 border-ok pl-3">{r.solution}</p>}
                      {r.cves.length > 0 && <p className="ident break-all">{r.cves.join(" ")}</p>}
                    </div>
                  </Reveal>
                </td>
                <td className="ident whitespace-nowrap align-top">{r.host}{r.port ? `:${r.port}` : ""}</td>
                <td className="w-36 align-top">
                  {r.qod === null ? <span className="muted text-xs">not given</span> : (
                    <span className="flex items-center gap-2">
                      <span aria-hidden className="h-1.5 w-16 rounded-full bg-ink"><span className="grow-x block h-full rounded-full bg-violet" style={{ width: `${r.qod}%` }} /></span>
                      <span className="ident">{r.qod}%</span>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {results.length > limit && <div className="border-t border-line p-3 text-center"><button className="btn" onClick={() => setLimit(limit + PAGE)}>Show {Math.min(PAGE, results.length - limit)} more of {results.length - limit}</button></div>}
    </section>
  );
}

export function OpenVasView({ space, detail, sources }: { space: Space; detail: ScanDetail; sources?: ReactNode }) {
  const base = `/${space}/scopes/${detail.scope.id}/openvas`;
  const reports = useResource<ImportedReport[]>(`${base}?scan_id=${detail.scan.id}`);
  const [chosen, setChosen] = useState<number | null>(null);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const report = reports.data?.find((r) => r.id === chosen) ?? reports.data?.[0];

  if (space === "demo") {
    return (
      <div>
        <PageHeader title="OpenVAS comparison">{sources}</PageHeader>
        <Empty title="No imported reports in the demo" icon={FileUp}>{HOSTED ? "A report has to come from a real OpenVAS scan. Switch to Recorded lab to see the comparison." : "A report has to come from a real OpenVAS scan. Import one in the live workspace."}</Empty>
      </div>
    );
  }

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    setProblem("");
    setBusy(true);
    try {
      const name = file.name.replace(/[^\w .()-]/g, "_").slice(-120);
      const created = await api.upload<{ id: number }>(`${base}?name=${encodeURIComponent(name)}`, file);
      setChosen(created.id);
      reports.reload();
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title="OpenVAS comparison" description={`Scan ${detail.scan.id}`}>
        {sources}
        {(reports.data?.length ?? 0) > 1 && (
          <Select label="Imported report" className="!w-auto max-w-[18rem]" value={String(report?.id)} onChange={(v) => setChosen(Number(v))} options={(reports.data ?? []).map((r) => ({ value: String(r.id), label: r.name }))} />
        )}
        {!HOSTED && <label className="btn btn-primary cursor-pointer focus-within:outline-2 focus-within:outline-cyan">
          <Upload size={14} />Import XML report
          <input type="file" className="sr-only" accept=".xml" disabled={busy} onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = ""; }} />
        </label>}
        {report && !HOSTED && (
          <button className="btn" onClick={() => window.confirm(`Remove ${report.name}?`) && api.remove(`/${space}/openvas/${report.id}`).then(() => { setChosen(null); reports.reload(); }, (e: Error) => setProblem(e.message))}>
            <Trash2 size={14} />Remove
          </button>
        )}
      </PageHeader>
      <div className="space-y-3 px-4 pb-4 lg:px-6">
        {busy && <Loading what="the report" />}
        {reports.loading && <Loading what="imported reports" />}
        {problem && <Notice tone="error" title="Import failed">{problem}</Notice>}
        {reports.error && <Notice tone="error" title="Could not load reports">{reports.error.message}</Notice>}
        {reports.data?.length === 0 && !busy && (
          <Empty title="No OpenVAS report imported" icon={FileUp}>
            <p>Export a finished scan from Greenbone or OpenVAS as XML. Only results for hosts inside {detail.scope.cidr} are kept, and they stay separate from NetSentinel's findings.</p>
          </Empty>
        )}
        {report && (
          <>
            <p className="muted break-all text-sm">{report.name}, imported {when(report.imported_at)}.{report.ignored > 0 && ` ${plural(report.ignored, "result")} outside the scope or without an address ignored.`}</p>
            {!detail.hosts.some((h) => h.enumerated) && (
              <Notice tone="warning" title="This scan did not examine any ports">
                There is nothing of NetSentinel's to compare. Choose a Standard or Full scan in the scan history.
              </Notice>
            )}
            {report.export.total !== null && report.export.exported !== null && report.export.exported < report.export.total && (
              <Notice tone="warning" title="This export was filtered">
                It holds {report.export.exported} of {report.export.total} results{report.export.min_qod !== null && `, with detection quality ${report.export.min_qod}% or higher`}. A CVE missing from it may have been filtered out, not ruled out.
              </Notice>
            )}
            <Overlap key={report.id} report={report} scan={detail.scan.id} />
            <p className="muted text-sm">
              {plural(report.comparison.openvas_without_cve, "OpenVAS result")} and {plural(report.comparison.netsentinel_checks, "NetSentinel rule finding")} carry no CVE and are not compared.
            </p>
            <Results key={`r${report.id}`} report={report} />
          </>
        )}
      </div>
    </div>
  );
}
