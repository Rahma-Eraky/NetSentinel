import { ChevronDown, Download, FileOutput, FileUp, HardDrive, Radar, ScrollText, Search, ShieldCheck, Trash2, type LucideIcon } from "lucide-react";
import { Fragment, useState } from "react";
import { api, useResource } from "../api";
import { PageHeader, Segmented } from "../design/layout";
import { Empty, Loading, Notice } from "../design/marks";
import { toast } from "../design/motion";
import { plural, when } from "../format";
import type { AuditEntry, Space } from "../types";

const ICONS: Record<string, LucideIcon> = { scan: Radar, scope: ShieldCheck, asset: HardDrive, capture: FileUp, report: FileOutput, evidence: FileOutput };
const TONE: Record<string, string> = { accepted: "border-ok/60 bg-ok/10", refused: "border-high bg-high/10 text-high", failed: "border-critical bg-critical/10 text-rose" };

const describe = (entry: AuditEntry) =>
  Object.entries(entry.detail)
    .filter(([, v]) => v !== null && v !== "")
    .map(([k, v]) => [k.replace(/_/g, " "), Array.isArray(v) ? v.join(" ") : typeof v === "object" ? JSON.stringify(v) : String(v)] as const);

export function LogView({ space }: { space: Space }) {
  const log = useResource<AuditEntry[]>(`/${space}/audit`);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [outcome, setOutcome] = useState("all");
  const [open, setOpen] = useState<number | null>(null);
  const entries = log.data ?? [];
  const outcomes = [...new Set(entries.map((e) => e.outcome))];
  const shown = entries.filter((e) => (outcome === "all" || e.outcome === outcome) && `${e.action} ${e.target} ${describe(e).join(" ")}`.toLowerCase().includes(query.toLowerCase()));

  return (
    <div>
      <PageHeader title="Activity log">
        <button className="btn" onClick={() => api.download(`/${space}/audit.md`, "activity-log.md").then(() => toast("Saved activity-log.md to your downloads"), (e: Error) => setError(e.message))}>
          <Download size={14} />Export as Markdown
        </button>
      </PageHeader>
      <div className="space-y-3 px-4 pb-6 lg:px-6">
        {error && <Notice tone="error">{error}</Notice>}
        {log.error && <Notice tone="error">{log.error.message}</Notice>}
        {log.loading && <Loading what="activity log" />}
        {log.data?.length === 0 && <Empty title="Nothing recorded" icon={ScrollText}>Scope changes, scan requests, refusals and exports are listed here.</Empty>}
        {entries.length > 0 && (
          <section className="panel overflow-hidden">
            <div className="panel-head">
              <h2>{plural(shown.length, "entry", "entries")}</h2>
              <label className="relative ml-auto">
                <Search size={14} aria-hidden className="muted absolute left-2.5 top-2.5" />
                <input className="field w-52 pl-8" type="search" aria-label="Search the log" placeholder="Action, target, detail" value={query} onChange={(e) => setQuery(e.target.value)} />
              </label>
              <Segmented label="Filter by result" value={outcome} onChange={setOutcome} items={[["all", "All"], ...outcomes.map((o) => [o, o] as [string, string])]} />
            </div>
            <div tabIndex={0} className="overflow-x-auto">
              <table className="data-table">
                <thead><tr><th>Action</th><th>Time</th><th>Target</th><th>Result</th><th>Detail</th></tr></thead>
                <tbody className="stagger" key={`${outcome}-${query}`}>
                  {shown.map((e) => {
                    const Icon = ICONS[e.action.split(".")[0]] ?? ScrollText;
                    const Kind = e.action.endsWith("delete") ? Trash2 : Icon;
                    const detail = describe(e);
                    return (
                      <Fragment key={e.id}>
                        <tr>
                          <td className="ident relative whitespace-nowrap">
                            <span aria-hidden className="absolute bottom-0 left-[1.95rem] top-0 w-px bg-line" />
                            <span className="flex items-center gap-3">
                              <span aria-hidden className={`relative flex size-8 items-center justify-center rounded-full border bg-deep ${e.outcome === "refused" ? "border-high text-high" : e.outcome === "failed" ? "border-critical text-rose" : "border-edge text-cyan"}`}><Kind size={14} /></span>
                              {e.action}
                            </span>
                          </td>
                          <td className="muted whitespace-nowrap">{when(e.at)}</td>
                          <td className="ident whitespace-nowrap">{e.target}</td>
                          <td><span className={`rounded-full border px-2.5 py-0.5 text-xs ${TONE[e.outcome] ?? "border-edge"}`}>{e.outcome}</span></td>
                          <td>
                            {detail.length > 0 && (
                              <button className="flex items-center gap-1 text-sm text-cyan" aria-expanded={open === e.id} onClick={() => setOpen(open === e.id ? null : e.id)}>
                                {open === e.id ? "Hide" : "Show"}
                                <ChevronDown size={14} aria-hidden className={`transition-transform ${open === e.id ? "rotate-180" : ""}`} />
                              </button>
                            )}
                          </td>
                        </tr>
                        {open === e.id && (
                          <tr>
                            <td colSpan={5} className="bg-ink">
                              <dl className="enter grid grid-cols-[minmax(0,10rem)_1fr] gap-x-3 gap-y-1 text-sm">
                                {detail.map(([k, v]) => <div key={k} className="contents"><dt className="muted">{k}</dt><dd className="ident break-all">{v}</dd></div>)}
                              </dl>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
              {shown.length === 0 && <p className="muted p-4">No entry matches.</p>}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
