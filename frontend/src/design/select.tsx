import { Check, ChevronDown } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { EASE } from "./motion";

export interface Option {
  value: string;
  label: string;
}

interface Props {
  label: string;
  options: Option[];
  value?: string;
  onChange?: (value: string) => void;
  name?: string;
  icon?: ReactNode;
  className?: string;
}

interface Place {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  max: number;
}

export function Select({ label, options, value, onChange, name, icon, className = "" }: Props) {
  const [own, setOwn] = useState(options[0]?.value ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [place, setPlace] = useState<Place>({ left: 0, width: 0, top: 0, max: 280 });
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const id = useId();
  const current = value ?? own;
  const index = Math.max(0, options.findIndex((o) => o.value === current));
  const shown = options[index];

  useLayoutEffect(() => {
    if (!open) return;
    const put = () => {
      if (!button.current) return;
      const box = button.current.getBoundingClientRect();
      if (box.bottom < 0 || box.top > window.innerHeight) return setOpen(false);
      const below = window.innerHeight - box.bottom - 12;
      const above = box.top - 12;
      const up = below < Math.min(220, options.length * 34 + 10) && above > below;
      const width = Math.max(box.width, 176);
      const left = Math.max(8, Math.min(box.left, window.innerWidth - width - 8));
      setPlace({ left, width, max: Math.min(300, Math.max(120, up ? above : below)), ...(up ? { bottom: window.innerHeight - box.top + 4 } : { top: box.bottom + 4 }) });
    };
    put();
    const moved = (event: Event) => !list.current?.contains(event.target as Node) && put();
    window.addEventListener("resize", put);
    window.addEventListener("scroll", moved, true);
    return () => {
      window.removeEventListener("resize", put);
      window.removeEventListener("scroll", moved, true);
    };
  }, [open, options.length]);

  useEffect(() => {
    if (open) list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView?.({ block: "nearest" });
  }, [open, active]);

  const show = () => {
    setActive(index);
    setOpen(true);
  };
  const choose = (at: number) => {
    const option = options[at];
    setOpen(false);
    if (!option) return;
    setOwn(option.value);
    if (option.value !== current) onChange?.(option.value);
  };

  const keys = (event: KeyboardEvent) => {
    const step = (next: number) => {
      event.preventDefault();
      setActive(Math.min(options.length - 1, Math.max(0, next)));
    };
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
        event.preventDefault();
        show();
      }
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      return setOpen(false);
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      return choose(active);
    }
    if (event.key === "Tab") return setOpen(false);
    if (event.key === "ArrowDown") return step(active + 1);
    if (event.key === "ArrowUp") return step(active - 1);
    if (event.key === "Home") return step(0);
    if (event.key === "End") return step(options.length - 1);
    if (event.key.length === 1) {
      const now = Date.now();
      typed.current = { text: (now - typed.current.at > 700 ? "" : typed.current.text) + event.key.toLowerCase(), at: now };
      const found = options.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text));
      if (found >= 0) setActive(found);
    }
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        data-value={current}
        className={`field flex items-center gap-2 text-left ${open ? "!border-cyan/70" : ""} ${className}`}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={keys}
        onKeyUp={(e) => e.key === " " && e.preventDefault()}
        onBlur={() => setOpen(false)}
      >
        {icon}
        <span className="min-w-0 flex-1 truncate">{shown?.label ?? "nothing to choose"}</span>
        <ChevronDown size={14} aria-hidden className={`muted shrink-0 transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
      </button>
      {name && <input type="hidden" name={name} value={current} />}
      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.ul
              ref={list}
              id={id}
              role="listbox"
              aria-label={label}
              tabIndex={-1}
              initial={{ opacity: 0, y: place.top === undefined ? 6 : -6, scaleY: 0.94 }}
              animate={{ opacity: 1, y: 0, scaleY: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
              transition={{ duration: 0.18, ease: EASE }}
              className={`fixed z-[60] overflow-y-auto rounded-lg border border-edge bg-raised p-1 text-sm shadow-[0_18px_40px_-12px_rgb(0_0_0/0.8),0_0_0_1px_rgb(32_201_223/0.08)] ${place.top === undefined ? "origin-bottom" : "origin-top"}`}
              style={{ left: place.left, minWidth: place.width, maxWidth: "calc(100vw - 1rem)", top: place.top, bottom: place.bottom, maxHeight: place.max }}
              onPointerDown={(e) => e.preventDefault()}
            >
              {options.map((option, at) => (
                <li
                  key={option.value}
                  id={`${id}-${at}`}
                  data-index={at}
                  role="option"
                  aria-selected={option.value === current}
                  className={`flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 ${at === active ? "bg-cyan/15 text-text" : "text-muted"}`}
                  onPointerEnter={() => setActive(at)}
                  onClick={() => choose(at)}
                >
                  <span className="min-w-0 flex-1">{option.label}</span>
                  <Check size={14} aria-hidden className={`shrink-0 text-cyan ${option.value === current ? "" : "opacity-0"}`} />
                </li>
              ))}
            </motion.ul>
          )}
        </AnimatePresence>,
        button.current?.closest("dialog") ?? document.body,
      )}
    </>
  );
}
