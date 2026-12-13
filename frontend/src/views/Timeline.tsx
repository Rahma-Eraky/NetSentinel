import { GitCompare, Radar } from "lucide-react";
import { useEffect, useRef } from "react";
import { plural } from "../format";
import type { Scan } from "../types";

interface Props {
  scans: Scan[];
  selected: number | null;
  onSelect: (id: number) => void;
  onCompare: (before: number, after: number) => void;
}

export function Timeline({ scans, selected, onSelect, onCompare }: Props) {
  const ordered = [...scans].filter((s) => s.status === "completed").sort((a, b) => a.id - b.id);
  const index = ordered.findIndex((s) => s.id === selected);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    list.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [selected]);
  return (
    <section aria-label="Snapshots" className="panel mx-4 mb-2 flex shrink-0 items-center gap-3 px-3 py-1 lg:mx-6">
      <h2 className="muted text-sm font-medium max-md:hidden">Scan history</h2>
      <ol ref={list} className="flex min-w-0 flex-1 gap-2 overflow-x-auto py-0.5">
        {ordered.map((scan) => (
          <li key={scan.id} className="relative shrink-0">
            <button
              onClick={() => onSelect(scan.id)}
              aria-pressed={scan.id === selected}
              className={`flex items-center gap-2 rounded-md border px-3 py-0.5 text-left transition-colors ${scan.id === selected ? "border-cyan bg-raised" : "border-line bg-deep hover:border-edge"}`}
            >
              <Radar size={17} aria-hidden className={scan.id === selected ? "text-cyan" : "text-muted"} />
              <span>
                <span className="block text-sm font-semibold whitespace-nowrap">Scan {scan.id}, {scan.profile}</span>
                <span className="muted block text-xs whitespace-nowrap">
                  {scan.finished_at ? new Date(scan.finished_at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "not recorded"}. {plural(scan.host_count, "device")}, {scan.change_count ? <span className="text-medium">{plural(scan.change_count, "change")}</span> : "no changes"}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ol>
      {index > 0 && (
        <button className="btn max-sm:hidden" onClick={() => onCompare(ordered[index - 1].id, ordered[index].id)}>
          <GitCompare size={14} aria-hidden />Compare with previous
        </button>
      )}
    </section>
  );
}
