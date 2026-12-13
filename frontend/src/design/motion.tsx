import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, CircleCheck, CircleAlert, X } from "lucide-react";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

export const EASE = [0.22, 1, 0.36, 1] as const;
export const still = () => typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useCountUp(value: number): number {
  const [shown, setShown] = useState(() => (still() ? value : 0));
  const from = useRef(still() ? value : 0);

  useEffect(() => {
    const start = from.current;
    if (still() || start === value) {
      from.current = value;
      return setShown(value);
    }
    let frame = 0;
    const began = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - began) / 700);
      const current = Math.round(start + (value - start) * (1 - (1 - progress) ** 3));
      from.current = current;
      setShown(current);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return shown;
}

export function Count({ value }: { value: number }) {
  return <>{useCountUp(value)}</>;
}

export function Swap({ id, children, className }: { id: string | number; children: ReactNode; className?: string }) {
  return (
    <motion.div key={id} className={className} initial={{ opacity: 0.3, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE }}>
      {children}
    </motion.div>
  );
}

export function Reveal({ open, children, id }: { open: boolean; children: ReactNode; id?: string }) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div id={id} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: EASE }} className="overflow-hidden">
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Collapse({ title, meta, children, open: initial = false, heading: Heading = "h3", className = "" }: { title: ReactNode; meta?: ReactNode; children: ReactNode; open?: boolean; heading?: "h2" | "h3"; className?: string }) {
  const [open, setOpen] = useState(initial);
  const id = useId();
  return (
    <section className={className}>
      <Heading>
        <button className="group flex w-full items-center gap-3 py-2 text-left" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          <span className="min-w-0 flex-1">{title}</span>
          {meta && <span className="muted text-xs font-normal">{meta}</span>}
          <ChevronDown size={16} aria-hidden className={`muted shrink-0 transition-transform duration-300 group-hover:text-cyan ${open ? "rotate-180" : ""}`} />
        </button>
      </Heading>
      <Reveal open={open} id={id}><div className="pb-3 pt-1">{children}</div></Reveal>
    </section>
  );
}

export function Drawer({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const keys = (event: KeyboardEvent) => {
      if (event.key === "Escape") return close.current();
      if (event.key !== "Tab" || !panel.current) return;
      const stops = [...panel.current.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input, select, textarea, [tabindex="0"]')];
      if (!stops.length) return;
      const [first, last] = [stops[0], stops[stops.length - 1]];
      const inside = panel.current.contains(document.activeElement);
      if (event.shiftKey && (!inside || document.activeElement === first || document.activeElement === panel.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (!inside || document.activeElement === last)) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", keys);
    return () => {
      window.removeEventListener("keydown", keys);
      before?.focus?.();
    };
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div key="drawer" className="fixed inset-0 z-40 flex justify-end" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          <div aria-hidden className="absolute inset-0 bg-black/65" onClick={onClose} />
          <motion.div ref={panel} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} className="relative flex w-full max-w-xl flex-col border-l border-line bg-deep shadow-2xl outline-none" initial={{ x: 60 }} animate={{ x: 0 }} exit={{ x: 60 }} transition={{ duration: 0.35, ease: EASE }}>
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
              <p className="muted text-sm">{label}</p>
              <button className="btn btn-icon" aria-label={`Close ${label.toLowerCase()}`} onClick={onClose}><X size={15} aria-hidden /></button>
            </div>
            <div tabIndex={0} className="min-h-0 flex-1 overflow-y-auto">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Popover({ label, button, children, buttonClass = "btn", align = "right" }: { label: string; button: ReactNode; children: (close: () => void) => ReactNode; buttonClass?: string; align?: "left" | "right" }) {
  const [open, setOpen] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => !host.current?.contains(event.target as Node) && setOpen(false);
    const keys = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    window.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", keys);
    return () => {
      window.removeEventListener("pointerdown", outside);
      window.removeEventListener("keydown", keys);
    };
  }, [open]);

  return (
    <div ref={host} className="relative">
      <button ref={trigger} className={buttonClass} aria-label={label} aria-expanded={open} onClick={() => setOpen(!open)}>{button}</button>
      <AnimatePresence>
        {open && (
          <motion.div
            className={`absolute top-full z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-edge bg-surface p-3 shadow-2xl max-sm:fixed max-sm:inset-x-3 max-sm:top-28 max-sm:w-auto ${align === "right" ? "right-0 origin-top-right" : "left-0 origin-top-left"}`}
            initial={{ opacity: 0, scale: 0.95, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -4 }}
            transition={{ duration: 0.18, ease: EASE }}
          >
            {children(() => setOpen(false))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface Toast {
  id: number;
  text: string;
  tone: "success" | "error";
}

let toasts: Toast[] = [];
let next = 0;
const listeners = new Set<() => void>();
const emit = (value: Toast[]) => {
  toasts = value;
  listeners.forEach((listener) => listener());
};

export function toast(text: string, tone: Toast["tone"] = "success") {
  const id = ++next;
  emit([...toasts.slice(-2), { id, text, tone }]);
  window.setTimeout(() => emit(toasts.filter((t) => t.id !== id)), 4500);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function Toaster() {
  const shown = useSyncExternalStore(subscribe, () => toasts);
  return (
    <div aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2 max-sm:bottom-24">
      <AnimatePresence>
        {shown.map((t) => (
          <motion.div key={t.id} layout initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }} transition={{ duration: 0.25, ease: EASE }} className="relative flex items-start gap-3 overflow-hidden rounded-lg border border-edge bg-raised px-4 py-3 text-sm shadow-2xl">
            <motion.span aria-hidden className="mt-0.5 shrink-0" initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 420, damping: 16, delay: 0.1 }}>
              {t.tone === "success" ? <CircleCheck size={17} className="text-ok" /> : <CircleAlert size={17} className="text-critical" />}
            </motion.span>
            <p className="min-w-0 break-words">{t.text}</p>
            <motion.span aria-hidden className={`absolute bottom-0 left-0 h-0.5 ${t.tone === "success" ? "bg-ok" : "bg-critical"}`} initial={{ width: "100%" }} animate={{ width: "0%" }} transition={{ duration: 4.5, ease: "linear" }} />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
