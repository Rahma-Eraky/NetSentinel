import { ArrowLeftRight, CheckCheck, DoorClosed, DoorOpen, Fingerprint, History, MonitorCheck, MonitorOff, MonitorUp, RefreshCw, Search, ShieldAlert, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { api, useResource } from "../api";
import { PageHeader, Segmented } from "../design/layout";
import { Empty, Notice } from "../design/marks";
import { EASE, toast } from "../design/motion";
import { plural, when } from "../format";
import type { ChangeEvent, Comparison, Scan, Space } from "../types";

const LEVELS = { alert: "Alert", notice: "Notice", info: "Info" };
const RANK = { alert: 0, notice: 1, info: 2 };
const HUE: Record<string, string> = { new_device: "#22d3ee", device_returned: "#10b981", device_missing: "#eab308", mac_changed: "#ff7829", address_changed: "#60a5fa", port_opened: "#ff7829", port_closed: "#10b981", service_changed: "#60a5fa" };
const TONE = { alert: "border-high bg-high/10 text-high", notice: "border-medium bg-medium/10 text-medium", info: "border-edge bg-deep text-muted" };
const FIELD: Record<string, string> = { before: "Before", after: "After", service: "Service", mac: "MAC", found_by: "Found by", previously_found_by: "Previously found by", note: "Note", port: "Port", protocol: "Protocol" };
const KINDS: Record<string, { icon: LucideIcon; group: "devices" | "services" }> = {
  new_device: { icon: MonitorUp, group: "devices" },
  device_returned: { icon: MonitorCheck, group: "devices" },
  device_missing: { icon: MonitorOff, group: "devices" },
  mac_changed: { icon: Fingerprint, group: "devices" },
  address_changed: { icon: ArrowLeftRight, group: "devices" },
  port_opened: { icon: DoorOpen, group: "services" },
  port_closed: { icon: DoorClosed, group: "services" },
  service_changed: { icon: RefreshCw, group: "services" },
};

function NewFindings({ space, before, after, onCompare }: { space: Space; before: number; after: number; onCompare: (before: number, after: number) => void }) {
  const result = useResource<Comparison>(`/${space}/compare?before=${before}&after=${after}`);
  const data = result.data;
  if (!data || !data.before.exposure.enumerated || !data.after.exposure.enumerated || !data.introduced.length) return null;
  return (
    <motion.div initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} className="mt-2 flex flex-wrap items-center gap-3 rounded-xl border border-critical/40 bg-critical/8 px-4 py-2 text-sm">
      <ShieldAlert size={16} aria-hidden className="text-rose" />
      <span className="min-w-0 flex-1">{plural(data.introduced.length, "finding")} recorded here and not in scan {before}. That can reflect the target or how it was checked.</span>
      <button className="btn" onClick={() => onCompare(before, after)}>Open comparison</button>
    </motion.div>
  );
}

interface Props {
  space: Space;
  events: ChangeEvent[];
  scans: Scan[];
  onChanged: () => void;
  onInvestigate: (scanId: number, assetId: number) => void;
  onCompare?: (before: number, after: number) => void;
}

export function ChangesView({ space, events, scans, onChanged, onInvestigate, onCompare = () => {} }: Props) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"all" | "devices" | "services">("all");
  const [error, setError] = useState("");
  const shown = events.filter((e) => (!open || (!e.acknowledged && e.level === "alert")) && (kind === "all" || KINDS[e.kind]?.group === kind));
  const groups = [...new Set(shown.map((e) => e.scan_id))];
  const unread = events.filter((e) => !e.acknowledged && e.level === "alert").length;

  if (!events.length) return <Empty title="No changes yet" icon={History}>Changes appear after a second completed scan of the same scope.</Empty>;

  return (
    <div>
      <PageHeader title="Changes" description={`${plural(unread, "alert")} not yet reviewed`}>
        <Segmented label="Kind of change" value={kind} onChange={setKind} items={[["all", "All"], ["devices", "Devices"], ["services", "Services"]]} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="accent-cyan" checked={open} onChange={(e) => setOpen(e.target.checked)} /> Only unreviewed alerts
        </label>
      </PageHeader>
      <div className="px-4 pb-6 pt-1 lg:px-6">
        {error && <div className="mb-3"><Notice tone="error">{error}</Notice></div>}
        {!shown.length && <Empty title="Nothing matches" icon={Search}>No change fits these filters. Choose All to see every change.</Empty>}
        <ol>
          {groups.map((scanId) => {
            const scan = scans.find((s) => s.id === scanId);
            const items = shown.filter((e) => e.scan_id === scanId).sort((a, b) => RANK[a.level] - RANK[b.level]);
            const previous = items[0].previous_scan_id;
            return (
              <li key={scanId} className="relative pb-6 pl-7">
                <motion.span aria-hidden className="absolute bottom-0 left-0 top-2 w-px origin-top bg-gradient-to-b from-cyan/70 to-line" initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.8, ease: EASE }} />
                <span aria-hidden className="absolute -left-[5px] top-2 size-[11px] rounded-full bg-cyan shadow-[0_0_12px_var(--color-cyan)]" />
                <h2>Scan {scanId}<span className="muted ml-2 text-sm font-normal">{when(scan?.finished_at)}, compared with scan {previous}</span></h2>
                {previous !== null && <NewFindings space={space} before={previous} after={scanId} onCompare={onCompare} />}
                <ul className="mt-2 space-y-2">
                  <AnimatePresence initial>
                  {items.map((event, index) => {
                    const Icon = KINDS[event.kind]?.icon ?? History;
                    return (
                      <motion.li key={event.id} layout="position" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.35, delay: Math.min(index * 0.05, 0.4), ease: EASE }} className={`panel lift flex flex-wrap items-center gap-3 px-4 py-2.5 ${event.acknowledged ? "bg-deep" : ""}`}>
                        <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full border" style={{ color: HUE[event.kind], borderColor: `${HUE[event.kind]}66`, background: `${HUE[event.kind]}14` }}><Icon size={16} /></span>
                        <div className="min-w-0 flex-1 basis-56">
                          <p className="flex flex-wrap items-center gap-2 text-xs">
                            <span className={`rounded-full border px-2 font-medium ${TONE[event.level]}`}>{LEVELS[event.level]}</span>
                            <span className="muted flex items-center gap-1">{event.acknowledged && <CheckCheck size={13} aria-hidden />}{event.acknowledged ? "Reviewed" : "Not reviewed"}</span>
                          </p>
                          <details className="group mt-1">
                            <summary className="font-medium">{event.title}</summary>
                            <dl className="enter mt-2 grid grid-cols-[minmax(0,10rem)_1fr] gap-x-3 gap-y-1 rounded-md border border-line bg-deep p-3 text-sm">
                              {Object.entries(event.detail).map(([k, v]) => (
                                <div key={k} className="contents"><dt className="muted">{FIELD[k] ?? k}</dt><dd className="ident break-all">{v ?? "not observed"}</dd></div>
                              ))}
                            </dl>
                          </details>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {event.asset_id && <button className="btn" onClick={() => onInvestigate(event.kind === "device_missing" ? (event.previous_scan_id as number) : event.scan_id, event.asset_id as number)}>Investigate</button>}
                          <button className="btn" onClick={() => api.patch(`/${space}/events/${event.id}`, { acknowledged: !event.acknowledged }).then(() => { toast(event.acknowledged ? "Marked as not reviewed" : "Marked as reviewed"); onChanged(); }, (e: Error) => setError(e.message))}>
                            {event.acknowledged ? "Mark unreviewed" : "Mark reviewed"}
                          </button>
                        </div>
                      </motion.li>
                    );
                  })}
                  </AnimatePresence>
                </ul>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
