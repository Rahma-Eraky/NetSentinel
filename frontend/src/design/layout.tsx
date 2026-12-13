import { motion } from "motion/react";
import type { LucideIcon } from "lucide-react";
import { useId, type ReactNode } from "react";
import { Count, EASE } from "./motion";

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 lg:px-6">
      <div className="mr-auto min-w-0">
        <h1>{title}</h1>
        {description && <p className="muted text-xs">{description}</p>}
      </div>
      {children}
    </header>
  );
}

export function Figure({ label, value, hint, tint = "" }: { label: string; value: number | string; hint?: string; tint?: string }) {
  return (
    <div title={hint} className="group min-w-0">
      <p className={`whitespace-nowrap font-medium leading-6 tracking-tight tabular-nums first-letter:uppercase ${typeof value === "number" ? "text-2xl" : "text-base"} ${tint}`}>
        {typeof value === "number" ? <Count value={value} /> : value}
      </p>
      <p className="muted whitespace-nowrap text-xs">{label}</p>
    </div>
  );
}

export function Stat({ label, value, hint, icon: Icon, tint = "text-cyan" }: { label: string; value: number | string; hint?: ReactNode; icon?: LucideIcon; tint?: string }) {
  return (
    <div className="panel lift min-w-0 px-4 py-3">
      <p className="muted flex items-center gap-2 text-xs">{Icon && <Icon size={14} aria-hidden className={tint} />}{label}</p>
      <p className={`mt-1 font-medium leading-8 tracking-tight tabular-nums first-letter:uppercase ${typeof value === "number" ? "text-3xl" : "text-lg"}`}>{typeof value === "number" ? <Count value={value} /> : value}</p>
      {hint && <p className="muted text-xs">{hint}</p>}
    </div>
  );
}

type Item<T> = [T, string, LucideIcon?, number?];

function Pills<T extends string>({ items, value, onChange, role, label }: { items: Item<T>[]; value: T; onChange: (value: T) => void; role: "tablist" | "group"; label: string }) {
  const id = useId();
  return (
    <div role={role} aria-label={label} tabIndex={role === "tablist" ? 0 : undefined} className="flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-full border border-line bg-deep p-1">
      {items.map(([key, text, Icon, count]) => {
        const active = value === key;
        return (
          <button
            key={key}
            role={role === "tablist" ? "tab" : undefined}
            aria-selected={role === "tablist" ? active : undefined}
            aria-pressed={role === "group" ? active : undefined}
            onClick={() => onChange(key)}
            className={`relative flex items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${active ? "text-text" : "text-muted hover:text-text"}`}
          >
            {active && <motion.span layoutId={id} aria-hidden className="absolute inset-0 rounded-full bg-raised shadow-[inset_0_0_0_1px_var(--color-edge)]" transition={{ duration: 0.3, ease: EASE }} />}
            {Icon && <Icon size={14} aria-hidden className={`relative ${active ? "text-cyan" : ""}`} />}
            <span className="relative">{text}</span>
            {count !== undefined && <span className={`relative text-xs tabular-nums ${active ? "text-cyan" : "text-muted"}`}>{count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function Tabs<T extends string>(props: { label: string; items: Item<T>[]; value: T; onChange: (value: T) => void }) {
  return <Pills {...props} role="tablist" />;
}

export function Segmented<T extends string>(props: { label: string; items: Item<T>[]; value: T; onChange: (value: T) => void }) {
  return <Pills {...props} role="group" />;
}
