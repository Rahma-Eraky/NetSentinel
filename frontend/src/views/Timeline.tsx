import { when } from "../format";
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
  return (
    <section aria-label="Snapshots" className="flex items-stretch gap-3 border-t border-contour bg-slate px-3 py-2">
      <ol className="flex min-w-0 flex-1 overflow-x-auto">
        {ordered.map((scan) => (
          <li key={scan.id} className="min-w-36 flex-1">
            <button onClick={() => onSelect(scan.id)} aria-pressed={scan.id === selected} className="group block w-full text-left">
              <span aria-hidden className="relative block h-4">
                <span className="absolute inset-x-0 top-2 border-t border-contour" />
                <span className={`absolute left-0 top-0 h-4 border-l-2 ${scan.id === selected ? "border-teal" : "border-pencil group-hover:border-chalk"}`} />
              </span>
              <span className={`block pr-3 text-sm ${scan.id === selected ? "font-semibold text-teal" : ""}`}>Scan {scan.id}, {scan.profile}</span>
              <span className="block pr-3 text-xs muted">{when(scan.finished_at)}</span>
              <span className="block pr-3 text-xs muted">{scan.host_count} {scan.host_count === 1 ? "device" : "devices"}, {scan.change_count ? `${scan.change_count} ${scan.change_count === 1 ? "change" : "changes"}` : "no changes"}</span>
            </button>
          </li>
        ))}
      </ol>
      {index > 0 && (
        <button className="btn self-center max-sm:hidden" onClick={() => onCompare(ordered[index - 1].id, ordered[index].id)}>
          Compare with previous
        </button>
      )}
    </section>
  );
}
