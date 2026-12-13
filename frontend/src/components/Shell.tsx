import { Activity, AudioWaveform, FileText, GitCompare, History, Network, PanelLeftClose, PanelLeftOpen, ScrollText, ShieldAlert } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { Logo } from "./Logo";

export const VIEWS = [
  { key: "chart", label: "Network", icon: Network },
  { key: "findings", label: "Findings", icon: ShieldAlert },
  { key: "changes", label: "Changes", icon: History },
  { key: "compare", label: "Compare", icon: GitCompare },
  { key: "traffic", label: "Traffic", icon: AudioWaveform },
  { key: "reports", label: "Reports", icon: FileText },
  { key: "log", label: "Activity log", icon: ScrollText },
] as const;
export type View = (typeof VIEWS)[number]["key"];

export function Sidebar({ view, alerts, onView }: { view: View; alerts: number; onView: (view: View) => void }) {
  const [collapsed, setCollapsed] = useState(() => window.innerWidth < 1180);
  return (
    <div className={`flex shrink-0 flex-col border-line bg-deep max-sm:border-t sm:border-r sm:transition-[width] sm:duration-300 sm:ease-out ${collapsed ? "sm:w-14" : "sm:w-44"}`}>
      <div className={`flex h-14 items-center gap-2 overflow-hidden max-sm:hidden ${collapsed ? "px-3.5" : "px-4"}`}>
        <Logo className="size-7" />
        <span className={`whitespace-nowrap text-base font-semibold tracking-tight transition-opacity duration-300 ${collapsed ? "opacity-0" : ""}`}>Net<span className="font-normal text-muted">Sentinel</span></span>
      </div>
      <nav aria-label="Views" className="grid min-h-0 flex-1 grid-cols-4 sm:flex sm:flex-col sm:gap-0.5 sm:overflow-y-auto sm:overflow-x-hidden sm:pt-2">
        {VIEWS.map(({ key, label, icon: Icon }) => {
          const active = view === key;
          return (
            <button
              key={key}
              onClick={() => onView(key)}
              aria-current={active ? "page" : undefined}
              title={collapsed ? label : undefined}
              className={`group relative flex min-w-0 shrink-0 items-center justify-center gap-1.5 px-1 py-2.5 text-xs font-medium transition-colors focus-visible:-outline-offset-2 sm:justify-start sm:gap-3 sm:px-[1.1rem] sm:py-2 sm:text-sm ${active ? "text-text" : "text-muted hover:text-text"}`}
            >
              {active && (
                <motion.span layoutId="nav-active" aria-hidden className="absolute inset-0 bg-gradient-to-r from-cyan/16 to-transparent" transition={{ type: "spring", stiffness: 380, damping: 34 }}>
                  <span className="absolute inset-y-0 left-0 w-0.5 bg-cyan shadow-[0_0_12px_var(--color-cyan)] max-sm:inset-x-0 max-sm:inset-y-auto max-sm:top-0 max-sm:h-0.5 max-sm:w-auto" />
                </motion.span>
              )}
              <Icon size={17} strokeWidth={1.7} aria-hidden className={`relative shrink-0 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:scale-110 ${active ? "text-cyan" : ""}`} />
              <span className={`relative whitespace-nowrap ${collapsed ? "sm:sr-only" : ""}`}>{label}</span>
              {key === "changes" && alerts > 0 && <span className={`ident rounded-sm bg-high px-1 !text-xs leading-4 text-ink max-sm:absolute max-sm:right-1 max-sm:top-0.5 ${collapsed ? "sm:absolute sm:right-1.5 sm:top-0.5" : "relative sm:ml-auto"}`} aria-label={`${alerts} unreviewed alerts`}>{alerts}</span>}
            </button>
          );
        })}
      </nav>
      <div className="p-2 max-sm:hidden">
        <button className={`flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-xs text-muted transition-colors hover:bg-surface hover:text-text ${collapsed ? "justify-center" : ""}`} onClick={() => setCollapsed(!collapsed)} aria-expanded={!collapsed} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand sidebar" : undefined}>
          {collapsed ? <PanelLeftOpen size={16} aria-hidden /> : <PanelLeftClose size={16} aria-hidden />}
          <span className={collapsed ? "sr-only" : "whitespace-nowrap"}>{collapsed ? "Expand sidebar" : "Collapse"}</span>
        </button>
      </div>
    </div>
  );
}

export function RunningBadge({ phase, progress, onCancel }: { phase: string; progress: number; onCancel: () => void }) {
  return (
    <motion.div role="status" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-wrap items-center gap-3 rounded-lg border border-cyan/50 bg-surface py-1 pl-3 pr-1 text-sm shadow-[0_0_22px_-8px_var(--color-cyan)]">
      <Activity size={15} aria-hidden className="breathe text-cyan" />
      <span className="max-w-[14rem] truncate max-2xl:sr-only" title={phase}>{phase}</span>
      <progress aria-label="Scan progress" max={1} value={progress} className="meter h-1.5 w-24" />
      <span className="ident w-10">{Math.round(progress * 100)}%</span>
      <button className="btn" onClick={onCancel}>Cancel scan</button>
    </motion.div>
  );
}
