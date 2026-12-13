import { Braces, Download, DoorOpen, MonitorSmartphone, ShieldAlert, Terminal } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { api } from "../api";
import { PageHeader, Stat } from "../design/layout";
import { Collapse, EASE, toast } from "../design/motion";
import { LEVEL_COLOR, Notice } from "../design/marks";
import { LEVEL_LABEL, plural, seconds, size, when } from "../format";
import type { Scan, ScanDetail, Space } from "../types";

const DETAILED = 150;

export function ReportsView({ space, scans, detail }: { space: Space; scans: Scan[]; detail: ScanDetail }) {
  const [compareTo, setCompareTo] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const scan = detail.scan;
  const earlier = scans.filter((s) => s.status === "completed" && s.id < scan.id);
  const chosen = earlier.some((s) => String(s.id) === compareTo) ? compareTo : "";
  const examined = detail.hosts.filter((h) => h.enumerated);

  const save = (path: string, name: string) => {
    setError("");
    return api.download(path, name).then(() => toast(`Saved ${name} to your downloads`), (e: Error) => setError(e.message));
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
    <div>
      <PageHeader title={`Report for scan ${scan.id}`} description={`${detail.scope.name}, finished ${when(scan.finished_at)}`} />
      <div className="space-y-3 px-4 pb-6 lg:px-6">
        {space === "demo" && <Notice tone="warning">This report is marked as demonstration data.</Notice>}
        <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="space-y-3">
            <section className="panel space-y-3 p-5">
              <h2>Export</h2>
              <label className="block text-sm">
                <span className="muted">Include a before and after comparison with</span>
                <select className="field mt-1" value={chosen} onChange={(e) => setCompareTo(e.target.value)}>
                  <option value="">no earlier scan</option>
                  {earlier.map((s) => <option key={s.id} value={s.id}>Scan {s.id}, {s.profile}, {when(s.finished_at)}</option>)}
                </select>
              </label>
              <div className="flex flex-wrap gap-2">
                <button className="btn btn-primary" onClick={() => download("pdf")} disabled={Boolean(busy)} data-busy={busy === "pdf"}><Download size={14} />{busy === "pdf" ? "Preparing PDF" : "Download PDF"}</button>
                <button className="btn" onClick={() => download("json")} disabled={Boolean(busy)} data-busy={busy === "json"}><Braces size={14} />{busy === "json" ? "Preparing JSON" : "Download JSON"}</button>
              </div>
              {error && <Notice tone="error">{error}</Notice>}
            </section>
            <div className="grid grid-cols-2 gap-2">
              <Stat icon={MonitorSmartphone} label="Devices observed" value={detail.hosts.length} hint={`${examined.length} enumerated`} />
              <Stat icon={DoorOpen} label="Open ports" value={examined.length ? examined.reduce((n, h) => n + h.open_ports.length, 0) : "none read"} hint={`${scan.profile} profile`} />
              <Stat icon={ShieldAlert} label="Findings" value={examined.length || detail.findings.length ? detail.findings.length : "not checked"} hint={examined.length ? "all evidence grades" : "no ports were examined"} tint="text-high" />
              <Stat icon={Terminal} label="Scan time" value={scan.duration_seconds === null ? "not timed" : seconds(scan.duration_seconds)} hint={scan.privileged ? "privileged methods" : "no privileged methods"} />
            </div>
          </div>
          <motion.section key={`${scan.id}-${chosen}`} aria-label="Report preview" initial={{ opacity: 0, y: 24, rotateX: 6 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} transition={{ duration: 0.55, ease: EASE }} className="rounded-xl border border-line bg-deep p-3 sm:p-5">
            <div className="mx-auto max-w-xl rounded-lg border border-edge bg-surface px-6 py-5 shadow-2xl">
              <div className="flex items-center gap-2 border-b border-line pb-3">
                <img src="/mark.svg" alt="" className="size-7" />
                <p className="font-semibold">NetSentinel assessment</p>
                <p className="muted ml-auto text-xs">Scan {scan.id}</p>
              </div>
              <h2 className="mt-4">What the report contains</h2>
              <ol className="stagger mt-2 divide-y divide-line">
                {contents.map(([title, note], i) => (
                  <li key={title} className="flex items-baseline gap-3 py-2">
                    <span aria-hidden className="ident w-4 text-cyan">{i + 1}</span>
                    <span className="text-sm font-medium">{title}</span>
                    <span className="muted ml-auto max-w-[55%] text-right text-xs">{note}</span>
                  </li>
                ))}
              </ol>
              {detail.findings.length > 0 && (
                <div aria-hidden className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full">
                  {(["critical", "high", "medium", "low", "unassessed"] as const).map((s) => {
                    const n = detail.findings.filter((f) => f.severity === s).length;
                    return n > 0 && <motion.span key={s} title={`${LEVEL_LABEL[s]} ${n}`} style={{ background: LEVEL_COLOR[s] }} initial={{ width: 0 }} animate={{ width: `${(n / detail.findings.length) * 100}%` }} transition={{ duration: 0.9, ease: EASE, delay: 0.2 }} />;
                  })}
                </div>
              )}
            </div>
          </motion.section>
        </div>
        <div className="panel divide-y divide-line px-5">
          <Collapse heading="h2" title={<span className="text-sm">Commands behind this scan</span>} meta={detail.commands.length}>
            {detail.commands.length === 0 ? (
              <p className="muted text-sm">None. Demonstration records were not produced by running commands.</p>
            ) : (
              <ul tabIndex={0} className="ident max-h-64 space-y-1 overflow-auto !text-xs">
                {detail.commands.map((c, i) => <li key={i} className="break-all rounded-lg bg-ink px-3 py-1.5">{c.argv.join(" ")}</li>)}
              </ul>
            )}
          </Collapse>
          {detail.outputs.length > 0 && (
            <Collapse heading="h2" title={<span className="text-sm">Raw scanner output</span>} meta={plural(detail.outputs.length, "file")}>
              <p className="muted text-sm">The exact Nmap XML this scan was built from. The hash lets you show that a saved copy is unchanged.</p>
              <ul className="mt-2 divide-y divide-line">
                {detail.outputs.map((o) => (
                  <li key={o.ip} className="flex flex-wrap items-center gap-3 py-2">
                    <span className="ident">{o.ip}</span>
                    <span className="muted text-xs">{size(o.size)}</span>
                    <span className="ident muted min-w-0 flex-1 basis-60 break-all !text-xs">SHA-256 {o.sha256}</span>
                    <button className="btn" onClick={() => save(`/${space}/scans/${scan.id}/raw/${o.ip}`, `nmap-scan-${scan.id}-${o.ip}.xml`)}>
                      <Download size={14} />Download XML
                    </button>
                  </li>
                ))}
              </ul>
            </Collapse>
          )}
        </div>
        {scan.warnings.length > 0 && (
          <Notice tone="warning" title="Warnings from this scan">
            <ul>{scan.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
          </Notice>
        )}
      </div>
    </div>
  );
}
