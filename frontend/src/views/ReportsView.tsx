import { Braces, Check, Download, FileText, MonitorSmartphone, ShieldAlert, DoorOpen, Terminal } from "lucide-react";
import { useState } from "react";
import { api } from "../api";
import { Donut } from "../design/charts";
import { PageHeader, Stat } from "../design/layout";
import { LEVEL_COLOR, Notice } from "../design/marks";
import { LEVEL_LABEL, plural, seconds, size, when } from "../format";
import type { Scan, ScanDetail, Space } from "../types";

const DETAILED = 150;

export function ReportsView({ space, scans, detail }: { space: Space; scans: Scan[]; detail: ScanDetail }) {
  const [compareTo, setCompareTo] = useState("");
  const [busy, setBusy] = useState("");
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");
  const scan = detail.scan;
  const earlier = scans.filter((s) => s.status === "completed" && s.id < scan.id);
  const chosen = earlier.some((s) => String(s.id) === compareTo) ? compareTo : "";
  const examined = detail.hosts.filter((h) => h.enumerated);

  const save = (path: string, name: string) => {
    setError("");
    setSaved("");
    return api.download(path, name).then(() => setSaved(name), (e: Error) => setError(e.message));
  };
  const download = (kind: "pdf" | "json") => {
    setBusy(kind);
    save(`/${space}/scans/${scan.id}/report.${kind}${chosen ? `?compare_to=${chosen}` : ""}`, `netsentinel-${space === "demo" ? "demo-" : ""}scan-${scan.id}.${kind}`).finally(() => setBusy(""));
  };

  const contents = [
    ["Scope and authorisation", `${detail.scope.cidr} on ${detail.scope.interface}`],
    ["Summary and methodology", `how the ${scan.profile} profile collects its data`],
    ["Evidence grades", "confirmed, version match, possible"],
    ["Discovered assets", plural(detail.hosts.length, "device")],
    ["Findings in priority order", detail.findings.length > DETAILED ? `${DETAILED} in detail in the PDF, all ${detail.findings.length} in JSON` : plural(detail.findings.length, "finding")],
    ["Changes since the previous scan", plural(scan.change_count, "change")],
    ...(chosen ? [["Before and after", `scan ${chosen} against scan ${scan.id}`]] : []),
    ...(detail.outputs.length ? [["Raw scanner output", "file sizes and SHA-256 hashes"]] : []),
    ["Coverage gaps and limitations", "what was not checked"],
  ];

  return (
    <div tabIndex={0} className="h-full overflow-auto">
      <PageHeader title={`Report for scan ${scan.id}`} description={`${detail.scope.name}, finished ${when(scan.finished_at)}`} />
      <div className="space-y-3 px-4 pb-6 lg:px-6">
        {space === "demo" && <Notice tone="warning">This report is marked as demonstration data.</Notice>}
        <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat icon={MonitorSmartphone} label="Devices observed" value={detail.hosts.length} hint={`${examined.length} enumerated`} />
          <Stat icon={DoorOpen} label="Open ports" value={examined.length ? examined.reduce((n, h) => n + h.open_ports.length, 0) : "none read"} hint={`${scan.profile} profile`} />
          <Stat icon={ShieldAlert} label="Findings" value={examined.length || detail.findings.length ? detail.findings.length : "not checked"} hint={examined.length ? "all evidence grades" : "no ports were examined"} tint="text-high" />
          <Stat icon={Terminal} label="Scan time" value={scan.duration_seconds === null ? "not timed" : seconds(scan.duration_seconds)} hint={scan.privileged ? "privileged methods" : "no privileged methods"} />
        </div>
        <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section className="panel p-4">
            <h2 className="flex items-center gap-2"><FileText size={18} aria-hidden className="text-cyan" />What the report contains</h2>
            <ol className="stagger mt-3 space-y-1.5">
              {contents.map(([title, note], i) => (
                <li key={title} className="flex items-baseline gap-3 rounded-md border border-line bg-deep px-3 py-2">
                  <span aria-hidden className="ident w-5 text-cyan">{i + 1}</span>
                  <span className="font-medium">{title}</span>
                  <span className="muted ml-auto text-right text-sm">{note}</span>
                </li>
              ))}
            </ol>
          </section>
          <div className="space-y-3">
            <section className="panel space-y-3 p-4">
              <h2>Export</h2>
              <label className="block text-sm">
                <span className="muted">Include a before and after comparison with</span>
                <select className="field mt-1" value={chosen} onChange={(e) => setCompareTo(e.target.value)}>
                  <option value="">no earlier scan</option>
                  {earlier.map((s) => <option key={s.id} value={s.id}>Scan {s.id}, {s.profile}, {when(s.finished_at)}</option>)}
                </select>
              </label>
              <div className="flex flex-wrap gap-2">
                <button className="btn btn-primary" onClick={() => download("pdf")} disabled={Boolean(busy)}><Download size={14} />{busy === "pdf" ? "Preparing PDF" : "Download PDF"}</button>
                <button className="btn" onClick={() => download("json")} disabled={Boolean(busy)}><Braces size={14} />{busy === "json" ? "Preparing JSON" : "Download JSON"}</button>
              </div>
              {busy && <div aria-hidden className="h-1 overflow-hidden rounded-full bg-raised"><div className="working h-full w-1/3 rounded-full bg-cyan" /></div>}
              {saved && <Notice tone="success"><span className="flex items-center gap-1.5"><Check size={14} aria-hidden />Saved {saved} to your downloads.</span></Notice>}
              {error && <Notice tone="error">{error}</Notice>}
            </section>
            <section className="panel p-4">
              <h2 className="mb-2">Findings by severity</h2>
              <Donut caption="findings" slices={(["critical", "high", "medium", "low", "unassessed"] as const).map((s) => ({ key: s, label: LEVEL_LABEL[s], color: LEVEL_COLOR[s], value: detail.findings.filter((f) => f.severity === s).length }))} />
            </section>
          </div>
        </div>
        <section className="panel p-4">
          <h2>Commands behind this scan</h2>
          {detail.commands.length === 0 ? (
            <p className="muted">None. Demonstration records were not produced by running commands.</p>
          ) : (
            <ul tabIndex={0} className="ident mt-2 max-h-64 space-y-1 overflow-auto text-xs">
              {detail.commands.map((c, i) => <li key={i} className="break-all rounded-md border border-line bg-deep px-3 py-1.5">{c.argv.join(" ")}</li>)}
            </ul>
          )}
        </section>
        {detail.outputs.length > 0 && (
          <section className="panel p-4">
            <h2>Raw scanner output</h2>
            <p className="muted text-sm">The exact Nmap XML this scan was built from. The hash lets you show that a saved copy is unchanged.</p>
            <ul className="mt-2 divide-y divide-line">
              {detail.outputs.map((o) => (
                <li key={o.ip} className="flex flex-wrap items-center gap-3 py-2">
                  <span className="ident">{o.ip}</span>
                  <span className="muted text-xs">{size(o.size)}</span>
                  <span className="ident muted min-w-0 flex-1 basis-60 break-all text-xs">SHA-256 {o.sha256}</span>
                  <button className="btn" onClick={() => save(`/${space}/scans/${scan.id}/raw/${o.ip}`, `nmap-scan-${scan.id}-${o.ip}.xml`)}>
                    <Download size={14} />Download XML
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {scan.warnings.length > 0 && (
          <Notice tone="warning" title="Warnings from this scan">
            <ul>{scan.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
          </Notice>
        )}
      </div>
    </div>
  );
}
