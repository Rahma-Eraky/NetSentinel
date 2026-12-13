import { useState } from "react";
import { api } from "../api";
import { Empty, Notice } from "../design/marks";
import { plural, when } from "../format";
import type { ChangeEvent, Scan, Space } from "../types";

const LEVELS = { alert: "Alert", notice: "Notice", info: "Info" };
const RANK = { alert: 0, notice: 1, info: 2 };
const FIELD: Record<string, string> = { before: "Before", after: "After", service: "Service", mac: "MAC", found_by: "Found by", previously_found_by: "Previously found by", note: "Note", port: "Port", protocol: "Protocol" };

interface Props {
  space: Space;
  events: ChangeEvent[];
  scans: Scan[];
  onChanged: () => void;
  onInvestigate: (scanId: number, assetId: number) => void;
}

export function ChangesView({ space, events, scans, onChanged, onInvestigate }: Props) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const shown = events.filter((e) => !open || (!e.acknowledged && e.level === "alert"));
  const groups = [...new Set(shown.map((e) => e.scan_id))];
  const unread = events.filter((e) => !e.acknowledged && e.level === "alert").length;

  if (!events.length) return <Empty title="No changes yet">Changes appear after a second completed scan of the same scope.</Empty>;

  return (
    <div tabIndex={0} className="h-full overflow-auto">
      <div className="flex flex-wrap items-center gap-3 border-b border-contour px-4 py-2">
        <h1>Changes</h1>
        <span className="muted">{plural(unread, "alert")} not yet reviewed</span>
        <label className="ml-auto flex items-center gap-2 text-sm">
          <input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} /> Only unreviewed alerts
        </label>
      </div>
      {error && <div className="p-4"><Notice tone="error">{error}</Notice></div>}
      <ol className="max-w-4xl p-4">
        {groups.map((scanId) => {
          const scan = scans.find((s) => s.id === scanId);
          const items = shown.filter((e) => e.scan_id === scanId).sort((a, b) => RANK[a.level] - RANK[b.level]);
          return (
            <li key={scanId} className="relative border-l border-contour pb-6 pl-5">
              <span aria-hidden className="absolute -left-[5px] top-1.5 size-2.5 bg-pencil" />
              <h2>Scan {scanId}<span className="muted ml-2 text-sm font-normal">{when(scan?.finished_at)}, compared with scan {items[0].previous_scan_id}</span></h2>
              <ul className="mt-2 divide-y divide-contour/60">
                {items.map((event) => (
                  <li key={event.id} className={`flex flex-wrap items-start gap-3 py-2 ${event.acknowledged ? "opacity-60" : ""}`}>
                    <span className={`w-14 shrink-0 border px-1 text-center text-xs font-semibold ${event.level === "alert" ? "border-high text-high" : event.level === "notice" ? "border-medium text-medium" : "border-contour text-pencil"}`}>{LEVELS[event.level]}</span>
                    <details className="min-w-0 flex-1 basis-60">
                      <summary className="cursor-pointer">{event.title}</summary>
                      <dl className="mt-2 grid grid-cols-[10rem_1fr] gap-x-2 text-sm">
                        {Object.entries(event.detail).map(([k, v]) => (
                          <div key={k} className="contents"><dt className="muted">{FIELD[k] ?? k}</dt><dd className="ident break-all">{v ?? "not observed"}</dd></div>
                        ))}
                      </dl>
                    </details>
                    {event.asset_id && <button className="btn" onClick={() => onInvestigate(event.kind === "device_missing" ? (event.previous_scan_id as number) : event.scan_id, event.asset_id as number)}>Investigate</button>}
                    <button className="btn" onClick={() => api.patch(`/${space}/events/${event.id}`, { acknowledged: !event.acknowledged }).then(onChanged, (e: Error) => setError(e.message))}>
                      {event.acknowledged ? "Mark unreviewed" : "Mark reviewed"}
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
