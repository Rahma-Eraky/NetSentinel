import { Download } from "lucide-react";
import { useState } from "react";
import { api } from "../api";
import { Notice } from "../design/marks";
import { when } from "../format";
import type { Scan, ScanDetail, Space } from "../types";

export function ReportsView({ space, scans, detail }: { space: Space; scans: Scan[]; detail: ScanDetail }) {
  const [compareTo, setCompareTo] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const scan = detail.scan;
  const earlier = scans.filter((s) => s.status === "completed" && s.id < scan.id);
  const chosen = earlier.some((s) => String(s.id) === compareTo) ? compareTo : "";

  const download = (kind: "pdf" | "json") => {
    setBusy(kind);
    setError("");
    api
      .download(`/${space}/scans/${scan.id}/report.${kind}${chosen ? `?compare_to=${chosen}` : ""}`, `netsentinel-${space === "demo" ? "demo-" : ""}scan-${scan.id}.${kind}`)
      .catch((e: Error) => setError(e.message))
      .finally(() => setBusy(""));
  };

  return (
    <div tabIndex={0} className="h-full overflow-auto">
      <div className="max-w-3xl space-y-5 p-4">
        <h1>Report for scan {scan.id}</h1>
        <p>
          {detail.scope.name}, <span className="ident">{detail.scope.cidr}</span>, finished {when(scan.finished_at)}. It contains scope, methodology, devices, findings with evidence and remediation, changes and limitations.
        </p>
        {space === "demo" && <Notice tone="warning">This report is marked as demonstration data.</Notice>}
        <label className="block max-w-sm text-sm">
          <span className="muted">Include a before and after comparison with</span>
          <select className="field mt-1" value={chosen} onChange={(e) => setCompareTo(e.target.value)}>
            <option value="">no earlier scan</option>
            {earlier.map((s) => <option key={s.id} value={s.id}>Scan {s.id}, {when(s.finished_at)}</option>)}
          </select>
        </label>
        <div className="flex gap-2">
          <button className="btn btn-primary" onClick={() => download("pdf")} disabled={Boolean(busy)}><Download size={14} />{busy === "pdf" ? "Preparing PDF" : "Download PDF"}</button>
          <button className="btn" onClick={() => download("json")} disabled={Boolean(busy)}><Download size={14} />{busy === "json" ? "Preparing JSON" : "Download JSON"}</button>
        </div>
        {error && <Notice tone="error">{error}</Notice>}
        <section>
          <h2>Commands behind this scan</h2>
          {detail.commands.length === 0 ? (
            <p className="muted">None. Demonstration records were not produced by running commands.</p>
          ) : (
            <ul className="ident mt-2 space-y-1 text-xs">
              {detail.commands.map((c, i) => <li key={i} className="break-all border-l border-contour pl-2">{c.argv.join(" ")}</li>)}
            </ul>
          )}
        </section>
        {detail.outputs.length > 0 && (
          <section>
            <h2>Raw scanner output</h2>
            <p className="muted text-sm">The exact Nmap XML this scan was built from. The hash lets you show that a saved copy is unchanged.</p>
            <ul className="mt-2 divide-y divide-contour/60">
              {detail.outputs.map((o) => (
                <li key={o.ip} className="flex flex-wrap items-center gap-3 py-2">
                  <span className="ident">{o.ip}</span>
                  <span className="ident muted min-w-0 flex-1 break-all text-xs">SHA-256 {o.sha256}</span>
                  <button className="btn" onClick={() => api.download(`/${space}/scans/${scan.id}/raw/${o.ip}`, `nmap-scan-${scan.id}-${o.ip}.xml`).catch((e: Error) => setError(e.message))}>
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
