import { ChevronDown, Download, FileOutput, FileUp, HardDrive, Radar, ScrollText, Search, ShieldCheck, Trash2, type LucideIcon } from "lucide-react";
import { Fragment, useState } from "react";
import { api, useResource } from "../api";
import { PageHeader, Segmented } from "../design/layout";
import { Empty, Loading, Notice } from "../design/marks";
import { Reveal, toast } from "../design/motion";
import { plural, when } from "../format";
import type { AuditEntry, Space } from "../types";

const ICONS: Record<string, LucideIcon> = { scan: Radar, scope: ShieldCheck, asset: HardDrive, capture: FileUp, report: FileOutput, evidence: FileOutput };
const TONE: Record<string, string> = { accepted: "border-ok/60 bg-ok/10", refused: "border-high bg-high/10 text-high", failed: "border-critical bg-critical/10 text-rose" };
const PAGE = 100;
const ANIMATED = 14;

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
  const [limit, setLimit] = useState(PAGE);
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
          <>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="mr-auto !text-base">{plural(shown.length, "entry", "entries")}</h2>
              <label className="relative">
                <Search size={14} aria-hidden className="muted absolute left-2.5 top-2.5" />
                <input className="field w-56 pl-8" type="search" aria-label="Search the log" placeholder="Action, target, detail" value={query} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} />
              </label>
              <Segmented label="Filter by result" value={outcome} onChange={(v) => { setOutcome(v); setLimit(PAGE); }} items={[["all", "All"], ...outcomes.map((o) => [o, o] as [string, string])]} />
            </div>
            <ol aria-label="Events" key={`${outcome}-${query}`}>
              {shown.slice(0, limit).map((e, index) => {
                const Kind = e.action.endsWith("delete") ? Trash2 : (ICONS[e.action.split(".")[0]] ?? ScrollText);
                const detail = describe(e);
                const day = new Date(e.at).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
                const first = index === 0 || day !== new Date(shown[index - 1].at).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
                const expanded = open === e.id;
                return (
                  <Fragment key={e.id}>
                    {first && <li className="muted py-2 pl-32 text-xs font-medium max-sm:pl-11">{day}</li>}
                    <li className={`relative grid grid-cols-[6.5rem_2rem_minmax(0,1fr)] gap-x-2 max-sm:grid-cols-[2rem_minmax(0,1fr)] ${index < ANIMATED ? "enter" : ""}`} style={index < ANIMATED ? { animationDelay: `${index * 35}ms` } : undefined}>
                      <time dateTime={e.at} className="ident muted pt-2.5 text-right !text-xs max-sm:hidden">{new Date(e.at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</time>
                      <span aria-hidden className="relative flex justify-center">
                        <span className="absolute inset-y-0 w-px bg-line" />
                        <span className={`relative mt-1.5 flex size-7 items-center justify-center rounded-full border bg-ink transition-shadow ${e.outcome === "refused" ? "border-high text-high" : e.outcome === "failed" ? "border-critical text-rose" : "border-edge text-cyan"} ${expanded ? "shadow-[0_0_12px_-2px_currentColor]" : ""}`}><Kind size={13} /></span>
                      </span>
                      <div className={`mb-0.5 min-w-0 rounded-lg border transition-colors ${expanded ? "border-line bg-surface" : "border-transparent hover:bg-surface"}`}>
                        <button className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-left disabled:cursor-default" disabled={!detail.length} aria-expanded={detail.length ? expanded : undefined} onClick={() => setOpen(expanded ? null : e.id)}>
                          <span className="ident font-medium">{e.action}</span>
                          <span className="ident muted min-w-0 flex-1 basis-32 break-all">{e.target}</span>
                          <span className={`chip ${TONE[e.outcome] ?? "border-edge"}`}>{e.outcome}</span>
                          <ChevronDown size={14} aria-hidden className={`muted shrink-0 transition-transform duration-300 ${expanded ? "rotate-180" : ""} ${detail.length ? "" : "invisible"}`} />
                        </button>
                        <Reveal open={expanded}>
                          <dl className="mx-3 mb-3 grid grid-cols-[minmax(0,9rem)_1fr] gap-x-3 gap-y-1 rounded-md border border-line bg-ink p-3 text-sm">
                            <dt className="muted">time</dt><dd className="ident">{when(e.at)}</dd>
                            {detail.map(([k, v]) => <div key={k} className="contents"><dt className="muted">{k}</dt><dd className="ident break-all">{v}</dd></div>)}
                          </dl>
                        </Reveal>
                      </div>
                    </li>
                  </Fragment>
                );
              })}
            </ol>
            {shown.length === 0 && <p className="muted">No entry matches.</p>}
            {shown.length > limit && <div className="text-center"><button className="btn" onClick={() => setLimit(limit + PAGE)}>Show {Math.min(PAGE, shown.length - limit)} more of {shown.length - limit}</button></div>}
          </>
        )}
      </div>
    </div>
  );
}
