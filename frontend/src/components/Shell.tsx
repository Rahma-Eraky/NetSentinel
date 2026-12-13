import { Activity, AudioWaveform, BookOpen, FileText, FlaskConical, GitCompare, History, Network, PanelLeftClose, PanelLeftOpen, Radio, ScrollText, ShieldAlert } from "lucide-react";
import { useState } from "react";
import type { Space } from "../types";

export const VIEWS = [
  { key: "chart", label: "Network", hint: "What answered and how it was found", icon: Network, group: "Assess" },
  { key: "findings", label: "Findings", hint: "Weaknesses and their evidence", icon: ShieldAlert, group: "Assess" },
  { key: "changes", label: "Changes", hint: "What differs between scans", icon: History, group: "Assess" },
  { key: "compare", label: "Compare", hint: "Before and after", icon: GitCompare, group: "Assess" },
  { key: "traffic", label: "Traffic", hint: "Captures and unusual activity", icon: AudioWaveform, group: "Analyse" },
  { key: "reports", label: "Reports", hint: "PDF and JSON exports", icon: FileText, group: "Record" },
  { key: "log", label: "Activity log", hint: "What was requested and refused", icon: ScrollText, group: "Record" },
  { key: "learn", label: "Learn", hint: "How to read the results", icon: BookOpen, group: "Record" },
] as const;
export type View = (typeof VIEWS)[number]["key"];

export function Sidebar({ view, space, alerts, onView }: { view: View; space: Space; alerts: number; onView: (view: View) => void }) {
  const [collapsed, setCollapsed] = useState(() => window.innerWidth < 1180);
  const groups = [...new Set(VIEWS.map((v) => v.group))];
  return (
    <div className={`flex shrink-0 flex-col border-line bg-deep max-sm:border-t sm:border-r sm:transition-[width] sm:duration-200 ${collapsed ? "sm:w-[4.5rem]" : "sm:w-60"}`}>
      <div className="flex items-center gap-3 px-4 py-4 max-sm:hidden">
        <img src="/mark.svg" alt="" className="size-9 shrink-0" />
        {!collapsed && (
          <p className="min-w-0 leading-tight">
            <span className="block text-lg font-bold [font-stretch:125%]">Net<span className="text-cyan">Sentinel</span></span>
            <span className="muted block text-xs">Lab network assessment</span>
          </p>
        )}
      </div>
      <nav aria-label="Views" tabIndex={0} className="grid min-h-0 flex-1 grid-cols-4 sm:flex sm:flex-col sm:overflow-y-auto sm:overflow-x-hidden sm:px-3">
        {groups.map((group) => (
          <div key={group} className="contents">
            <p className={`muted px-2 pb-1 pt-3 text-xs max-sm:hidden ${collapsed ? "sr-only" : ""}`}>{group}</p>
            {VIEWS.filter((v) => v.group === group).map(({ key, label, hint, icon: Icon }) => (
              <button
                key={key}
                onClick={() => onView(key)}
                aria-current={view === key ? "page" : undefined}
                title={collapsed ? `${label}: ${hint}` : hint}
                className={`relative flex min-w-0 items-center justify-center gap-1.5 px-1 py-2 text-xs transition-colors sm:mb-0.5 sm:justify-start sm:gap-3 sm:rounded-md sm:px-3 sm:py-2 sm:text-sm sm:font-medium ${collapsed ? "sm:!justify-center" : ""} ${view === key ? "bg-raised text-cyan shadow-[inset_0_2px_0_var(--color-cyan)] sm:shadow-[inset_3px_0_0_var(--color-cyan)]" : "text-muted hover:bg-surface hover:text-text"}`}
              >
                <Icon size={17} aria-hidden className="shrink-0" />
                <span className={`${collapsed ? "sm:sr-only" : ""} whitespace-nowrap`}>{label}</span>
                {key === "changes" && alerts > 0 && <span className={`ident rounded-full bg-high px-1.5 text-xs leading-4 text-ink max-sm:absolute max-sm:right-1 max-sm:top-0.5 ${collapsed ? "sm:absolute sm:right-1 sm:top-0.5" : "sm:ml-auto"}`} aria-label={`${alerts} unreviewed alerts`}>{alerts}</span>}
              </button>
            ))}
          </div>
        ))}
      </nav>
      <div className="space-y-2 p-3 max-sm:hidden">
        <p className={`flex items-center gap-2 rounded-md border px-2.5 py-2 text-xs ${space === "demo" ? "border-medium/60 bg-medium/10 text-medium" : "border-ok/50 bg-ok/8"} ${collapsed ? "justify-center" : ""}`}>
          {space === "demo" ? <FlaskConical size={15} aria-hidden /> : <Radio size={15} aria-hidden className="text-ok" />}
          <span className={collapsed ? "sr-only" : ""}>{space === "demo" ? "Demo workspace, fictional data" : "Live workspace, your lab"}</span>
        </p>
        <button className="flex w-full items-center justify-center gap-2 rounded-md px-2 py-1.5 text-xs text-muted hover:bg-surface hover:text-text" onClick={() => setCollapsed(!collapsed)} aria-expanded={!collapsed}>
          {collapsed ? <PanelLeftOpen size={16} aria-hidden /> : <PanelLeftClose size={16} aria-hidden />}
          <span className={collapsed ? "sr-only" : ""}>{collapsed ? "Expand sidebar" : "Collapse sidebar"}</span>
        </button>
      </div>
    </div>
  );
}

export function RunningBadge({ phase, progress, onCancel }: { phase: string; progress: number; onCancel: () => void }) {
  return (
    <div role="status" className="enter flex flex-wrap items-center gap-3 rounded-lg border border-cyan/50 bg-surface px-3 py-1 text-sm">
      <Activity size={15} aria-hidden className="text-cyan" />
      <span>{phase}</span>
      <progress aria-label="Scan progress" max={1} value={progress} className="h-1.5 w-32 accent-cyan" />
      <span className="ident w-10">{Math.round(progress * 100)}%</span>
      <button className="btn" onClick={onCancel}>Cancel scan</button>
    </div>
  );
}
