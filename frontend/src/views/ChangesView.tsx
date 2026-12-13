import { ArrowLeftRight, CheckCheck, ChevronDown, DoorClosed, DoorOpen, Fingerprint, History, MonitorCheck, MonitorOff, MonitorUp, RefreshCw, Search, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { api, useResource } from "../api";
import { PageHeader, Segmented } from "../design/layout";
import { Empty, Notice } from "../design/marks";
import { Count, EASE, Reveal, toast } from "../design/motion";
import { plural, when } from "../format";
import type { ChangeEvent, Comparison, Scan, Space } from "../types";

const LEVELS = { alert: "Alert", notice: "Notice", info: "Info" };
const RANK = { alert: 0, notice: 1, info: 2 };
const HUE: Record<string, string> = { new_device: "#20c9df", device_returned: "#10b981", device_missing: "#eab308", mac_changed: "#ff7b25", address_changed: "#60a5fa", port_opened: "#ff7b25", port_closed: "#10b981", service_changed: "#60a5fa" };
const TONE = { alert: "border-high bg-high/10 text-high", notice: "border-medium bg-medium/10 text-medium", info: "border-edge text-muted" };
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

function FindingDelta({ space, before, after, onCompare }: { space: Space; before: number; after: number; onCompare: (before: number, after: number) => void }) {
  const result = useResource<Comparison>(`/${space}/compare?before=${before}&after=${after}`);
  const data = result.data;
  if (!data || !data.before.exposure.enumerated || !data.after.exposure.enumerated) return null;
  const parts = [
    { key: "new", label: "newly observed", value: data.introduced.length, color: "#ff7b25" },
    { key: "resolved", label: "resolved", value: data.resolved.length, color: "#10b981" },
    { key: "same", label: "persistent", value: data.persisting.length, color: "#64748b" },
    { key: "unchecked", label: "not rechecked", value: data.unverified.length, color: "#eab308" },
  ].filter((p) => p.value > 0 || p.key !== "unchecked");
  const total = Math.max(1, parts.reduce((sum, p) => sum + p.value, 0));
  return (
    <motion.div initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.4, ease: EASE }} className="mt-2 rounded-lg border border-line bg-surface px-4 py-2.5 text-sm">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <span className="muted">Findings since scan {before}</span>
        {parts.map((p) => (
          <span key={p.key} className="flex items-center gap-1.5">
            <span aria-hidden className="size-2 rounded-full" style={{ background: p.color }} />
            <span className="font-medium tabular-nums"><Count value={p.value} /></span>
            <span className="muted">{p.label}</span>
          </span>
        ))}
        <button className="btn ml-auto" onClick={() => onCompare(before, after)}>Open comparison</button>
      </div>
      <div aria-hidden className="mt-2 flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-ink">
        {parts.map((p) => p.value > 0 && <motion.span key={p.key} className="h-full" style={{ background: p.color, minWidth: "0.4rem" }} initial={{ width: 0 }} animate={{ width: `${(p.value / total) * 100}%` }} transition={{ duration: 0.9, ease: EASE, delay: 0.1 }} />)}
      </div>
      {data.introduced.length > 0 && <p className="muted mt-1.5 text-xs">A new finding can reflect the target or how it was checked.</p>}
    </motion.div>
  );
}

function EventRow({ event, index, onInvestigate, onReview }: { event: ChangeEvent; index: number; onInvestigate: () => void; onReview: () => void }) {
  const [open, setOpen] = useState(false);
  const kind = KINDS[event.kind];
  const Icon = kind?.icon ?? History;
  const color = HUE[event.kind] ?? "#94a3b8";
  return (
    <motion.li layout="position" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.35, delay: Math.min(index * 0.05, 0.4), ease: EASE }} className="relative">
      <motion.span aria-hidden className="absolute -left-[2.4rem] top-2.5 flex size-8 items-center justify-center rounded-full border bg-ink" style={{ color, borderColor: `${color}80` }} initial={{ scale: 0 }} animate={{ scale: 1, boxShadow: event.acknowledged ? "0 0 0 0 transparent" : `0 0 14px -4px ${color}` }} transition={{ type: "spring", stiffness: 380, damping: 20, delay: Math.min(index * 0.05, 0.4) }}>
        <Icon size={15} />
      </motion.span>
      <div className={`rounded-lg border px-4 py-2 transition-colors hover:border-cyan/35 ${event.acknowledged ? "border-transparent" : "border-line bg-surface"}`}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="min-w-0 flex-1 basis-60">
            <button className="group flex items-center gap-2 text-left font-medium" aria-expanded={open} onClick={() => setOpen(!open)}>
              {event.title}
              <ChevronDown size={14} aria-hidden className={`muted shrink-0 transition-transform duration-300 group-hover:text-cyan ${open ? "rotate-180" : ""}`} />
            </button>
            <p className="muted flex flex-wrap items-center gap-2 text-xs">
              <span className={`chip ${TONE[event.level]}`}>{LEVELS[event.level]}</span>
              <span className="flex items-center gap-1">{event.acknowledged && <CheckCheck size={13} aria-hidden />}{event.acknowledged ? "Reviewed" : "Not reviewed"}</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {event.asset_id && <button className="btn" onClick={onInvestigate}>Investigate</button>}
            <button className="btn" onClick={onReview}>{event.acknowledged ? "Mark unreviewed" : "Mark reviewed"}</button>
          </div>
        </div>
        <Reveal open={open}>
          <dl className="mt-2 grid grid-cols-[minmax(0,10rem)_1fr] gap-x-3 gap-y-1 rounded-md border border-line bg-deep p-3 text-sm">
            {Object.entries(event.detail).map(([k, v]) => (
              <div key={k} className="contents"><dt className="muted">{FIELD[k] ?? k}</dt><dd className="ident break-all">{v ?? "not observed"}</dd></div>
            ))}
          </dl>
        </Reveal>
      </div>
    </motion.li>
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
              <li key={scanId} className="relative pb-7 pl-12">
                <motion.span aria-hidden className="absolute bottom-0 left-[15px] top-3 w-px origin-top bg-gradient-to-b from-cyan/70 to-line" initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.9, ease: EASE }} />
                <span aria-hidden className="absolute left-[9px] top-1.5 size-[13px] rounded-full border-2 border-cyan bg-ink shadow-[0_0_14px_var(--color-cyan)]" />
                <h2>Scan {scanId}<span className="muted ml-2 text-sm font-normal">{when(scan?.finished_at)}, compared with scan {previous}</span></h2>
                {previous !== null && <FindingDelta space={space} before={previous} after={scanId} onCompare={onCompare} />}
                <ul className="mt-3 space-y-2">
                  <AnimatePresence initial>
                    {items.map((event, index) => (
                      <EventRow
                        key={event.id}
                        event={event}
                        index={index}
                        onInvestigate={() => onInvestigate(event.kind === "device_missing" ? (event.previous_scan_id as number) : event.scan_id, event.asset_id as number)}
                        onReview={() => api.patch(`/${space}/events/${event.id}`, { acknowledged: !event.acknowledged }).then(() => { toast(event.acknowledged ? "Marked as not reviewed" : "Marked as reviewed"); onChanged(); }, (e: Error) => setError(e.message))}
                      />
                    ))}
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
