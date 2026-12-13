import { motion } from "motion/react";
import { EASE } from "./motion";

export interface Slice {
  key: string;
  label: string;
  value: number;
  color: string;
}

export function Donut({ slices, caption, active, onPick }: { slices: Slice[]; caption: string; active?: string; onPick?: (key: string) => void }) {
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const round = 2 * Math.PI * 42;
  let offset = 0;
  return (
    <figure className="flex items-center gap-4">
      <div className="relative size-24 shrink-0">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" role="img" aria-label={`${caption}: ${slices.map((s) => `${s.value} ${s.label}`).join(", ")}`}>
          <circle cx="50" cy="50" r="42" fill="none" stroke="#252a30" strokeWidth="11" />
          {total > 0 && slices.filter((s) => s.value > 0).map((s) => {
            const length = (s.value / total) * round;
            const arc = (
              <circle key={s.key} cx="50" cy="50" r="42" fill="none" stroke={s.color} strokeWidth={active === s.key ? 15 : 11} strokeDasharray={`${Math.max(length - 1.5, 0.5)} ${round}`} strokeDashoffset={-offset} className="transition-all duration-500">
                <title>{`${s.label}: ${s.value}`}</title>
              </circle>
            );
            offset += length;
            return arc;
          })}
        </svg>
        <div aria-hidden className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold leading-none">{total}</span>
          <span className="muted text-xs">{caption}</span>
        </div>
      </div>
      <ul className="grid min-w-0 flex-1 text-xs">
        {slices.map((s) => {
          const body = (
            <>
              <span aria-hidden className="size-2.5 shrink-0 rounded-sm" style={{ background: s.color }} />
              <span className="min-w-0 flex-1 truncate text-left">{s.label}</span>
              <span className="ident">{s.value}</span>
            </>
          );
          return (
            <li key={s.key}>
              {onPick ? (
                <button aria-pressed={active === s.key} onClick={() => onPick(active === s.key ? "" : s.key)} className={`flex w-full items-center gap-2 rounded-md px-2 hover:bg-raised ${active === s.key ? "bg-raised" : ""}`}>{body}</button>
              ) : (
                <span className="flex items-center gap-2 px-2">{body}</span>
              )}
            </li>
          );
        })}
      </ul>
    </figure>
  );
}

export interface Bar {
  name: string;
  value: number;
  color: string;
  text?: string;
  low?: number;
  high?: number;
}

export function BarGroups({ groups, max, label }: { groups: { title: string; bars: Bar[] }[]; max?: number; label: string }) {
  const peak = max ?? Math.max(1, ...groups.flatMap((g) => g.bars.map((b) => b.value)));
  return (
    <div role="group" aria-label={label} className="space-y-3">
      {groups.map((group) => (
        <div key={group.title}>
          <p className="mb-1 text-sm font-medium">{group.title}</p>
          <ul className="space-y-1">
            {group.bars.map((bar) => (
              <li key={bar.name} className="grid grid-cols-[minmax(0,11rem)_1fr_3.5rem] items-center gap-2 text-xs max-sm:grid-cols-[minmax(0,7rem)_1fr_3rem]">
                <span className="muted truncate" title={bar.name}>{bar.name}</span>
                <span className="relative h-2.5 rounded-full bg-ink">
                  <motion.span className="absolute inset-y-0 left-0 rounded-full" style={{ background: bar.color }} initial={{ width: 0 }} animate={{ width: `${(bar.value / peak) * 100}%` }} transition={{ duration: 0.8, ease: EASE }} />
                  {bar.low !== undefined && bar.high !== undefined && bar.high > bar.low && (
                    <span aria-hidden className="absolute -bottom-1 h-1.5 border-x border-b border-text/80" style={{ left: `${(bar.low / peak) * 100}%`, width: `${((bar.high - bar.low) / peak) * 100}%` }} title={`Across seeds ${Math.round(bar.low * 100)}% to ${Math.round(bar.high * 100)}%`} />
                  )}
                </span>
                <span className="ident text-right">{bar.text ?? bar.value}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
