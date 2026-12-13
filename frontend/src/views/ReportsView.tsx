import { Braces, Check, Download } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { api } from "../api";
import { Logo } from "../components/Logo";
import { Donut } from "../design/charts";
import { PageHeader } from "../design/layout";
import { Select } from "../design/select";
import { Collapse, Count, EASE, toast } from "../design/motion";
import { LEVEL_COLOR, Notice } from "../design/marks";
import { LEVEL_LABEL, plural, seconds, size, when } from "../format";
import type { Scan, ScanDetail, Space } from "../types";

const DETAILED = 150;

export function ReportsView({ space, scans, detail }: { space: Space; scans: Scan[]; detail: ScanDetail }) {
  const [compareTo, setCompareTo] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const scan = detail.scan;
  const earlier = scans.filter((s) => s.status === "completed" && s.id < scan.id);
  const chosen = earlier.some((s) => String(s.id) === compareTo) ? compareTo : "";
  const examined = detail.hosts.filter((h) => h.enumerated);

  const save = (path: string, name: string) => {
    setError("");
    return api.download(path, name).then(() => { toast(`Saved ${name} to your downloads`); return true; }, (e: Error) => { setError(e.message); return false; });
  };
  const download = (kind: "pdf" | "json") => {
    setBusy(kind);
    save(`/${space}/scans/${scan.id}/report.${kind}${chosen ? `?compare_to=${chosen}` : ""}`, `netsentinel-${space === "demo" ? "demo-" : ""}scan-${scan.id}.${kind}`).then((saved) => { setBusy(""); setDone(saved ? kind : ""); window.setTimeout(() => setDone(""), 2400); });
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

  const severities = (["critical", "high", "medium", "low", "unassessed"] as const).map((key) => ({ key, label: LEVEL_LABEL[key], color: LEVEL_COLOR[key], value: detail.findings.filter((f) => f.severity === key).length }));
  const checked = examined.length > 0 || detail.findings.length > 0;
  const figures: [string, number | string][] = [
    ["devices observed", detail.hosts.length],
    ["open ports", examined.length ? examined.reduce((n, h) => n + h.open_ports.length, 0) : "none read"],
    ["findings", checked ? detail.findings.length : "not checked"],
    ["scan time", scan.duration_seconds === null ? "not timed" : seconds(scan.duration_seconds)],
  ];
  const action = (kind: "pdf" | "json", Icon: typeof Download, primary: boolean) => (
    <button className={`btn w-full !justify-between !py-2.5 ${primary ? "btn-primary" : ""}`} onClick={() => download(kind)} disabled={Boolean(busy)} data-busy={busy === kind}>
      <span className="flex items-center gap-2">
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={done === kind ? "done" : kind} initial={{ scale: 0, rotate: -60 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ duration: 0.2 }}>
            {done === kind ? <Check size={15} aria-hidden /> : <Icon size={15} aria-hidden />}
          </motion.span>
        </AnimatePresence>
        Download {kind.toUpperCase()}
      </span>
    </button>
  );

  return (
    <div>
      <PageHeader title={`Report for scan ${scan.id}`} description={`${detail.scope.name}, finished ${when(scan.finished_at)}`} />
      <div className="space-y-3 px-4 pb-6 lg:px-6">
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <motion.section key={`${scan.id}-${chosen}`} aria-label="Report preview" initial={{ opacity: 0, y: 28, rotateX: 7 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} transition={{ duration: 0.6, ease: EASE }} style={{ transformPerspective: 1200 }} className="mx-auto w-full max-w-3xl overflow-hidden rounded-lg border border-edge bg-surface shadow-[0_30px_60px_-30px_black]">
            <motion.div aria-hidden className="h-1 origin-left bg-cyan" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.8, delay: 0.2, ease: EASE }} />
            <div className="px-6 py-6 sm:px-9">
              <div className="flex flex-wrap items-center gap-2">
                <Logo className="size-7" />
                <p className="font-semibold">NetSentinel assessment</p>
                <p className="muted ml-auto text-xs">Scan {scan.id}, {scan.profile} profile</p>
              </div>
              <h2 className="mt-6 !text-3xl !font-medium">Network security assessment</h2>
              <p className="muted mt-1">{detail.scope.name}, <span className="ident">{detail.scope.cidr}</span></p>
              <p className="muted text-sm">{when(scan.finished_at)}. {scan.privileged ? "Privileged methods used." : "No privileged methods."}</p>
              {space === "demo" && <p className="chip mt-2 border-medium/70 text-medium">Demonstration data</p>}
              <dl className="mt-5 grid grid-cols-2 gap-y-3 border-y border-line py-4 sm:grid-cols-4">
                {figures.map(([label, value]) => (
                  <div key={label} className="flex flex-col-reverse">
                    <dt className="muted text-xs">{label}</dt>
                    <dd className={`font-medium tabular-nums first-letter:uppercase ${typeof value === "number" ? "text-3xl" : "text-lg leading-10"}`}>{typeof value === "number" ? <Count value={value} /> : value}</dd>
                  </div>
                ))}
              </dl>
              {detail.findings.length > 0 ? (
                <div className="mt-5 flex flex-wrap items-center gap-x-8 gap-y-3">
                  <Donut className="size-32" caption="findings" slices={severities} />
                  <ul aria-label="Findings by severity" className="min-w-0 flex-1 basis-52 space-y-1 text-sm">
                    {severities.map((s, i) => (
                      <li key={s.key} className="grid grid-cols-[6rem_1fr_2.5rem] items-center gap-3">
                        <span className="muted">{s.label}</span>
                        <span aria-hidden className="h-1.5 rounded-full bg-ink"><motion.span className="block h-full rounded-full" style={{ background: s.color }} initial={{ width: 0 }} animate={{ width: `${(s.value / detail.findings.length) * 100}%` }} transition={{ duration: 0.9, delay: 0.3 + i * 0.07, ease: EASE }} /></span>
                        <span className="ident text-right">{s.value}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="muted mt-5 text-sm">{checked ? "No findings for what was checked." : "No ports were examined, so nothing was assessed."}</p>
              )}
              <h3 className="mt-6">What the report contains</h3>
              <ol className="stagger mt-2 divide-y divide-line">
                {contents.map(([title, note], i) => (
                  <li key={title} className="flex items-baseline gap-3 py-2">
                    <span aria-hidden className="ident w-4 text-cyan">{i + 1}</span>
                    <span className="text-sm font-medium">{title}</span>
                    <span className="muted ml-auto max-w-[55%] text-right text-xs">{note}</span>
                  </li>
                ))}
              </ol>
            </div>
          </motion.section>
          <section className="panel space-y-3 p-4 lg:sticky lg:top-3 lg:col-start-2 lg:row-start-1">
            <h2>Export</h2>
            <div className="text-sm">
              <span className="muted">Include a before and after comparison with</span>
              <Select label="Compare with" className="mt-1" value={chosen} onChange={setCompareTo} options={[{ value: "", label: "no earlier scan" }, ...earlier.map((s) => ({ value: String(s.id), label: `Scan ${s.id}, ${s.profile}, ${when(s.finished_at)}` }))]} />
            </div>
            {action("pdf", Download, true)}
            {action("json", Braces, false)}
            {error && <Notice tone="error">{error}</Notice>}
          </section>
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
