import { motion } from "motion/react";
import type { LucideIcon } from "lucide-react";
import { useId, type ReactNode } from "react";
import { Count } from "./motion";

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
  const tabs = role === "tablist";
  return (
    <div role={role} aria-label={label} tabIndex={tabs ? 0 : undefined} className={tabs ? "flex max-w-full gap-1 overflow-x-auto border-b border-line" : "flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-lg border border-line bg-deep p-0.5"}>
      {items.map(([key, text, Icon, count]) => {
        const active = value === key;
        return (
          <button
            key={key}
            role={tabs ? "tab" : undefined}
            aria-selected={tabs ? active : undefined}
            aria-pressed={tabs ? undefined : active}
            onClick={() => onChange(key)}
            className={`relative flex items-center justify-center gap-1.5 whitespace-nowrap text-sm font-medium transition-colors ${tabs ? "px-3 py-2" : "rounded-md px-3 py-1"} ${active ? "text-text" : "text-muted hover:text-text"}`}
          >
            {active && <motion.span layoutId={id} aria-hidden className={tabs ? "absolute inset-x-1 bottom-0 h-0.5 rounded-full bg-cyan shadow-[0_0_10px_var(--color-cyan)]" : "absolute inset-0 rounded-md bg-raised shadow-[inset_0_0_0_1px_var(--color-edge)]"} transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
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
