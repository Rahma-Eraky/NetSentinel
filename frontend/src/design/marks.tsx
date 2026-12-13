import { TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { GRADE_LABEL, GRADE_MEANING, LEVEL_LABEL, LEVEL_LETTER } from "../format";
import type { Grade, Level } from "../types";

const LEVEL_STYLE: Record<Level, string> = {
  critical: "bg-critical text-graphite border-critical",
  high: "bg-high text-graphite border-high",
  medium: "border-medium text-medium border-2",
  low: "border-low text-low",
  unassessed: "border-pencil text-pencil border-dashed",
  none: "border-contour text-pencil",
  unknown: "border-contour hatched text-pencil",
};

export function LevelMark({ level, score, label = true }: { level: Level; score?: number | null; label?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span aria-hidden className={`ident inline-flex h-5 min-w-5 items-center justify-center border px-1 text-xs font-semibold ${LEVEL_STYLE[level]}`}>
        {score === null || score === undefined ? LEVEL_LETTER[level] : score.toFixed(1)}
      </span>
      <span className={label ? "" : "sr-only"}>{LEVEL_LABEL[level]}</span>
    </span>
  );
}

const GRADE_LINE: Record<Grade, string> = { confirmed: "border-solid border-chalk", version_match: "border-dashed border-chalk", possible: "border-dotted border-pencil" };

export function GradeMark({ grade }: { grade: Grade }) {
  return (
    <span className={`inline-block whitespace-nowrap border-b-2 ${GRADE_LINE[grade]}`} title={GRADE_MEANING[grade]}>
      {GRADE_LABEL[grade]}
    </span>
  );
}

export function Notice({ tone = "info", title, children }: { tone?: "info" | "warning" | "error"; title?: string; children: ReactNode }) {
  const edge = tone === "error" ? "border-critical" : tone === "warning" ? "border-medium" : "border-teal";
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`border-l-2 ${edge} bg-raised px-3 py-2 text-sm`}>
      {title && (
        <p className="flex items-center gap-2 font-semibold">
          {tone !== "info" && <TriangleAlert size={14} aria-hidden />}
          {title}
        </p>
      )}
      <div className="break-words">{children}</div>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="m-auto max-w-md p-8 text-center">
      <h2>{title}</h2>
      <div className="muted mt-2">{children}</div>
    </div>
  );
}

export function Loading({ what }: { what: string }) {
  return (
    <p role="status" className="muted m-auto animate-pulse p-8">
      Loading {what}
    </p>
  );
}
