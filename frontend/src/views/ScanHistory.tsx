import { ChevronDown, GitCompare, History } from "lucide-react";
import { Popover } from "../design/motion";
import { plural } from "../format";
import type { Scan } from "../types";

interface Props {
  scans: Scan[];
  selected: number | null;
  onSelect: (id: number) => void;
  onCompare: (before: number, after: number) => void;
}

const day = (value: string | null) => (value ? new Date(value).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "not recorded");

export function ScanHistory({ scans, selected, onSelect, onCompare }: Props) {
  const ordered = [...scans].filter((s) => s.status === "completed").sort((a, b) => b.id - a.id);
  const index = ordered.findIndex((s) => s.id === selected);
  const previous = index >= 0 ? ordered[index + 1] : undefined;
  return (
    <Popover
      label={`Scan history, showing scan ${selected}`}
      button={<><History size={15} aria-hidden className="text-cyan" /><span className="tabular-nums">Scan {selected}</span><ChevronDown size={14} aria-hidden className="muted" /></>}
    >
      {(close) => (
        <section aria-label="Snapshots">
          <h2 className="px-1 pb-2 !text-sm">Scan history</h2>
          <ol className="stagger max-h-[min(22rem,55vh)] overflow-y-auto">
            {ordered.map((scan) => (
              <li key={scan.id} className="relative pl-5 before:absolute before:bottom-0 before:left-[0.4rem] before:top-0 before:w-px before:bg-line last:before:bottom-1/2 first:before:top-1/2">
                <span aria-hidden className={`absolute left-[0.15rem] top-1/2 size-2.5 -translate-y-1/2 rounded-full border-2 ${scan.id === selected ? "border-cyan bg-cyan shadow-[0_0_10px_var(--color-cyan)]" : "border-muted bg-surface"}`} />
                <button
                  aria-pressed={scan.id === selected}
                  onClick={() => { onSelect(scan.id); close(); }}
                  className={`block w-full rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-raised ${scan.id === selected ? "bg-raised" : ""}`}
                >
                  <span className="block text-sm font-medium">Scan {scan.id}, {scan.profile}</span>
                  <span className="muted block text-xs">
                    {day(scan.finished_at)}. {plural(scan.host_count, "device")}, {scan.change_count ? <span className="text-medium">{plural(scan.change_count, "change")}</span> : "no changes"}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          {previous && (
            <button className="btn mt-3 w-full" onClick={() => { onCompare(previous.id, ordered[index].id); close(); }}>
              <GitCompare size={14} aria-hidden />Compare with previous
            </button>
          )}
        </section>
      )}
    </Popover>
  );
}
