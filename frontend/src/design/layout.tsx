import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useCountUp } from "./motion";

export function PageHeader({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2 lg:px-6">
      <div className="flex min-w-0 flex-1 basis-64 flex-wrap items-baseline gap-x-3">
        <h1>{title}</h1>
        <p className="muted text-sm">{description}</p>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

function Count({ value }: { value: number }) {
  return <>{useCountUp(value)}</>;
}

export function Stat({ label, value, hint, icon: Icon, tint = "text-cyan" }: { label: string; value: number | string; hint?: ReactNode; icon: LucideIcon; tint?: string }) {
  return (
    <div className="panel lift flex min-w-0 items-center gap-3 px-3 py-1.5">
      <span aria-hidden className={`hidden size-9 shrink-0 items-center justify-center rounded-md bg-deep sm:flex lg:max-xl:hidden ${tint}`}>
        <Icon size={18} />
      </span>
      <div className="min-w-0">
        <p className="muted text-xs">{label}</p>
        <p className={`font-semibold leading-7 tabular-nums [font-stretch:110%] ${typeof value === "number" ? "text-2xl" : "truncate text-lg first-letter:uppercase"}`}>{typeof value === "number" ? <Count value={value} /> : value}</p>
        {hint && <p className="muted truncate text-xs">{hint}</p>}
      </div>
    </div>
  );
}

export function Tabs<T extends string>({ label, items, value, onChange }: { label: string; items: [T, string, LucideIcon?][]; value: T; onChange: (value: T) => void }) {
  return (
    <div role="tablist" aria-label={label} tabIndex={0} className="flex gap-1 overflow-x-auto rounded-lg border border-line bg-deep p-1">
      {items.map(([key, text, Icon]) => (
        <button
          key={key}
          role="tab"
          aria-selected={value === key}
          onClick={() => onChange(key)}
          className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${value === key ? "bg-raised text-cyan shadow-[inset_0_0_0_1px_var(--color-edge)]" : "text-muted hover:text-text"}`}
        >
          {Icon && <Icon size={15} aria-hidden />}
          {text}
        </button>
      ))}
    </div>
  );
}

export function Segmented<T extends string>({ label, items, value, onChange }: { label: string; items: [T, string, LucideIcon?][]; value: T; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex rounded-lg border border-line bg-deep p-1">
      {items.map(([key, text, Icon]) => (
        <button
          key={key}
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={`flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-1 text-sm font-medium transition-colors ${value === key ? "bg-raised text-cyan shadow-[inset_0_0_0_1px_var(--color-edge)]" : "text-muted hover:text-text"}`}
        >
          {Icon && <Icon size={15} aria-hidden />}
          {text}
        </button>
      ))}
    </div>
  );
}
