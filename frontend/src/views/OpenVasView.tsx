import { Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { api, useResource } from "../api";
import { Empty, GradeMark, Loading, Notice } from "../design/marks";
import { plural, when } from "../format";
import type { Grade, ImportedReport, ScanDetail, Space } from "../types";

function CveList({ title, note, items }: { title: string; note: string; items: { host: string; cve: string; grade?: Grade }[] }) {
  return (
    <details className="border-b border-contour py-2">
      <summary className="cursor-pointer">
        <span className="ident text-lg">{items.length}</span> <span className="font-semibold">{title}</span>
        <span className="muted block text-sm">{note}</span>
      </summary>
      <ul className="mt-2 max-h-60 space-y-1 overflow-auto">
        {items.map((i) => (
          <li key={`${i.host}${i.cve}`} className="flex flex-wrap items-center gap-3">
            <a className="ident text-teal underline underline-offset-4" href={`https://nvd.nist.gov/vuln/detail/${encodeURIComponent(i.cve)}`} target="_blank" rel="noreferrer noopener">{i.cve}</a>
            <span className="ident muted">{i.host}</span>
            {i.grade && <span className="text-sm"><GradeMark grade={i.grade} /></span>}
          </li>
        ))}
      </ul>
    </details>
  );
}

export function OpenVasView({ space, detail }: { space: Space; detail: ScanDetail }) {
  const base = `/${space}/scopes/${detail.scope.id}/openvas`;
  const reports = useResource<ImportedReport[]>(`${base}?scan_id=${detail.scan.id}`);
  const [chosen, setChosen] = useState<number | null>(null);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const report = reports.data?.find((r) => r.id === chosen) ?? reports.data?.[0];

  if (space === "demo") {
    return <Empty title="No imported reports in the demo">A report has to come from a real OpenVAS scan. Import one in the live workspace.</Empty>;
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
    <div tabIndex={0} className="h-full overflow-auto">
      <div className="flex flex-wrap items-center gap-3 border-b border-contour px-3 py-2">
        {(reports.data?.length ?? 0) > 1 && (
          <select className="field w-auto" aria-label="Imported report" value={report?.id} onChange={(e) => setChosen(Number(e.target.value))}>
            {reports.data?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        )}
        <label className="btn cursor-pointer focus-within:outline-2 focus-within:outline-teal">
          <Upload size={14} />Import XML report
          <input type="file" className="sr-only" accept=".xml" disabled={busy} onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {report && (
          <button className="btn" onClick={() => window.confirm(`Remove ${report.name}?`) && api.remove(`/${space}/openvas/${report.id}`).then(() => { setChosen(null); reports.reload(); }, (e: Error) => setProblem(e.message))}>
            <Trash2 size={14} />Remove
          </button>
        )}
      </div>
      {busy && <Loading what="the report" />}
      {reports.loading && <Loading what="imported reports" />}
      {problem && <Notice tone="error" title="Import failed">{problem}</Notice>}
      {reports.error && <Notice tone="error" title="Could not load reports">{reports.error.message}</Notice>}
      {reports.data?.length === 0 && !busy && (
        <Empty title="No OpenVAS report imported">
          <p>Export a finished scan from Greenbone or OpenVAS as XML. Only results for hosts inside {detail.scope.cidr} are kept, and they stay separate from NetSentinel's findings.</p>
        </Empty>
      )}
      {report && (
        <div className="grid gap-x-6 px-3 py-3 xl:grid-cols-[minmax(20rem,28rem)_1fr]">
          <section>
            <h2 className="break-all">Compared with scan {detail.scan.id}</h2>
            <p className="muted text-sm">{report.name}, imported {when(report.imported_at)}.{report.ignored > 0 && ` ${plural(report.ignored, "result")} outside the scope or without an address ignored.`}</p>
            {!detail.hosts.some((h) => h.enumerated) && (
              <Notice tone="warning" title="This scan did not examine any ports">
                There is nothing of NetSentinel's to compare. Choose a Standard or Full scan in the timeline below.
              </Notice>
            )}
            {report.export.total !== null && report.export.exported !== null && report.export.exported < report.export.total && (
              <Notice tone="warning" title="This export was filtered">
                It holds {report.export.exported} of {report.export.total} results{report.export.min_qod !== null && `, with detection quality ${report.export.min_qod}% or higher`}. A CVE missing from it may have been filtered out, not ruled out.
              </Notice>
            )}
            <CveList title={report.comparison.both.length === 1 ? "CVE reported by both" : "CVEs reported by both"} note="Two independent methods point the same way." items={report.comparison.both} />
            <CveList title="only in OpenVAS" note="Its tests can see things a version banner does not show." items={report.comparison.openvas_only} />
            <CveList title="only in NetSentinel" note="Version matches that this report does not contain. Verify before acting." items={report.comparison.netsentinel_only} />
            <p className="muted py-2 text-sm">
              {plural(report.comparison.openvas_without_cve, "OpenVAS result")} and {plural(report.comparison.netsentinel_checks, "NetSentinel rule finding")} carry no CVE and are not compared.
            </p>
          </section>
          <section tabIndex={0} className="min-w-0 overflow-x-auto">
            <h2>{plural(report.results.length, "OpenVAS result")}</h2>
            <table className="data-table mt-1">
              <thead><tr><th>Severity</th><th>Result</th><th>Where</th><th>Detection quality</th></tr></thead>
              <tbody>
                {report.results.slice(0, 300).map((r, i) => (
                  <tr key={i}>
                    <td className="ident whitespace-nowrap">{r.severity === null ? r.threat : r.severity.toFixed(1)}</td>
                    <td>
                      <details>
                        <summary className="cursor-pointer">{r.name}</summary>
                        {r.description && <p className="muted mt-1 text-sm">{r.description}</p>}
                        {r.solution && <p className="mt-1 text-sm">{r.solution}</p>}
                        {r.cves.length > 0 && <p className="ident mt-1 break-all">{r.cves.join(" ")}</p>}
                      </details>
                    </td>
                    <td className="ident whitespace-nowrap">{r.host}{r.port ? `:${r.port}` : ""}</td>
                    <td className="ident">{r.qod === null ? "" : `${r.qod}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}
    </div>
  );
}
