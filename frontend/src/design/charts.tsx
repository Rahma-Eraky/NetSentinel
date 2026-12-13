import { motion } from "motion/react";
import { useState } from "react";
import { Count, EASE } from "./motion";

export interface Slice {
  key: string;
  label: string;
  value: number;
  color: string;
}

export function Donut({ slices, caption, active, onPick, className = "size-36" }: { slices: Slice[]; caption: string; active?: string; onPick?: (key: string) => void; className?: string }) {
  const [hover, setHover] = useState("");
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const round = 2 * Math.PI * 42;
  const lit = slices.find((s) => s.key === (hover || active));
  let offset = 0;
  return (
    <div className={`relative shrink-0 ${className}`}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-90 overflow-visible" role="img" aria-label={`${caption}: ${slices.map((s) => `${s.value} ${s.label}`).join(", ")}`}>
        <circle cx="50" cy="50" r="42" fill="none" stroke="#262c33" strokeWidth="10" />
        {total > 0 && slices.filter((s) => s.value > 0).map((s) => {
          const length = (s.value / total) * round;
          const from = offset;
          offset += length;
          const on = lit?.key === s.key;
          return (
            <motion.circle
              key={s.key}
              cx="50" cy="50" r="42" fill="none" stroke={s.color}
              initial={{ strokeDasharray: `0 ${round}`, strokeDashoffset: 0, strokeWidth: 10 }}
              animate={{ strokeDasharray: `${Math.max(length - 1.2, 0.6)} ${round}`, strokeDashoffset: -from, strokeWidth: on ? 15 : 10, opacity: lit && !on ? 0.32 : 1 }}
              transition={{ duration: 0.7, ease: EASE }}
              className={onPick ? "cursor-pointer" : ""}
              style={on ? { filter: `drop-shadow(0 0 4px ${s.color})` } : undefined}
              onPointerEnter={() => setHover(s.key)}
              onPointerLeave={() => setHover("")}
              onClick={() => onPick?.(active === s.key ? "" : s.key)}
            >
              <title>{`${s.label}: ${s.value}`}</title>
            </motion.circle>
          );
        })}
      </svg>
      <div aria-hidden className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-medium leading-none tabular-nums"><Count value={lit ? lit.value : total} /></span>
        <span className="muted mt-0.5 text-xs">{lit ? lit.label.toLowerCase() : caption}</span>
      </div>
    </div>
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
