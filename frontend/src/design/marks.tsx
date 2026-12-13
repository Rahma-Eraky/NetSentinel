import { CircleAlert, CircleCheck, Info, SearchX, TriangleAlert, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { GRADE_LABEL, GRADE_MEANING, LEVEL_LABEL, LEVEL_LETTER } from "../format";
import type { Grade, Level } from "../types";

const LEVEL_STYLE: Record<Level, string> = {
  critical: "bg-critical text-ink border-critical",
  high: "bg-high text-ink border-high",
  medium: "bg-medium/15 border-medium text-medium",
  low: "bg-low/15 border-low text-low",
  unassessed: "border-muted text-muted border-dashed",
  none: "border-edge text-muted",
  unknown: "border-edge hatched text-muted",
};

export const LEVEL_COLOR: Record<Level, string> = {
  critical: "#ff3b55",
  high: "#ff7829",
  medium: "#eab308",
  low: "#60a5fa",
  unassessed: "#94a3b8",
  none: "#4b5563",
  unknown: "#4b5563",
};

export function LevelMark({ level, score, label = true }: { level: Level; score?: number | null; label?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span aria-hidden className={`ident inline-flex h-6 min-w-6 items-center justify-center rounded-full border px-2 text-xs font-semibold ${LEVEL_STYLE[level]}`}>
        {score === null || score === undefined ? LEVEL_LETTER[level] : score.toFixed(1)}
      </span>
      <span className={label ? "" : "sr-only"}>{LEVEL_LABEL[level]}</span>
    </span>
  );
}

const GRADE_STYLE: Record<Grade, string> = {
  confirmed: "border-solid border-ok bg-ok/10",
  version_match: "border-dashed border-cyan/80",
  possible: "border-dotted border-muted text-muted",
};

export function GradeMark({ grade }: { grade: Grade }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded-full border px-2.5 text-xs leading-5 ${GRADE_STYLE[grade]}`} title={GRADE_MEANING[grade]}>
      {GRADE_LABEL[grade]}
    </span>
  );
}

const TONES: Record<"info" | "warning" | "error" | "success", { box: string; icon: LucideIcon; tint: string }> = {
  info: { box: "border-cyan/40 bg-cyan/8", icon: Info, tint: "text-cyan" },
  warning: { box: "border-medium/50 bg-medium/10", icon: TriangleAlert, tint: "text-medium" },
  error: { box: "border-critical/60 bg-critical/10", icon: CircleAlert, tint: "text-rose" },
  success: { box: "border-ok/50 bg-ok/10", icon: CircleCheck, tint: "text-ok" },
};

export function Notice({ tone = "info", title, children }: { tone?: "info" | "warning" | "error" | "success"; title?: string; children: ReactNode }) {
  const { box, icon: Icon, tint } = TONES[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`enter flex gap-3 rounded-xl border px-3.5 py-2.5 text-sm ${box}`}>
      <Icon size={17} aria-hidden className={`mt-0.5 shrink-0 ${tint}`} />
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        <div className="break-words">{children}</div>
      </div>
    </div>
  );
}

export function Empty({ title, children, icon: Icon = SearchX }: { title: string; children?: ReactNode; icon?: LucideIcon }) {
  return (
    <div className="enter m-auto max-w-md p-8 text-center">
      <span aria-hidden className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full border border-line bg-surface text-cyan">
        <Icon size={26} />
      </span>
      <h2>{title}</h2>
      <div className="muted mt-2">{children}</div>
    </div>
  );
}

export function Loading({ what }: { what: string }) {
  return (
    <div role="status" className="m-auto w-full max-w-md space-y-3 p-8">
      <p className="muted text-center">Loading {what}</p>
      <div aria-hidden className="space-y-2">
        <div className="skeleton h-9" />
        <div className="skeleton h-9 w-5/6" />
        <div className="skeleton h-9 w-2/3" />
      </div>
    </div>
  );
}
