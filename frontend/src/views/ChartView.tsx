import { ArrowRight, Network, Radar, Search, Table2, Waypoints } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { Figure, PageHeader, Segmented } from "../design/layout";
import { EASE, Swap } from "../design/motion";
import { Empty, LevelMark, Notice } from "../design/marks";
import { Select } from "../design/select";
import { LEVEL_LABEL, LEVEL_ORDER, plural } from "../format";
import { buildChart, hostName, lastOctet, matches, type Arrangement } from "../graph/chart";
import { Topology } from "../graph/Topology";
import type { ChangeEvent, Host, Scan, ScanDetail, Space } from "../types";
import { Inspector } from "./Inspector";

type Display = "chart" | "table" | "methods";

interface Props {
  space: Space;
  detail: ScanDetail;
  changes: ChangeEvent[];
  selected: number | null;
  latest?: Scan;
  running?: Scan;
  onSelect: (assetId: number | null) => void;
  onChanged: () => void;
  onFinding: (id: number) => void;
  onScan?: (id: number) => void;
}

function Mark({ on }: { on: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden className={`size-2.5 rounded-full border ${on ? "border-ok bg-ok" : "border-muted"}`} />
      {on ? "replied" : "silent"}
    </span>
  );
}

function HostTable({ hosts, selected, onSelect }: { hosts: Host[]; selected: number | null; onSelect: (id: number) => void }) {
  return (
    <table className="data-table">
      <thead>
        <tr><th>Address</th><th>Name</th><th>MAC and vendor</th><th>Role</th><th>Open ports</th><th>Priority</th></tr>
      </thead>
      <tbody>
        {hosts.map((host) => (
          <tr key={host.asset_id} data-selectable aria-selected={selected === host.asset_id} onClick={() => onSelect(host.asset_id)}>
            <td><button className="ident font-semibold text-cyan underline-offset-4 hover:underline">{host.ip}</button></td>
            <td>{hostName(host)}</td>
            <td className="min-w-48"><span className="ident whitespace-nowrap">{host.mac ?? "not observed"}</span><span className="muted block text-xs">{host.vendor}</span></td>
            <td>{host.role.role}<span className="muted block text-xs">{host.role.certainty}</span></td>
            <td className="ident min-w-44" title={host.open_ports.join(" ")}>{host.enumerated ? (host.open_ports.length > 6 ? `${host.open_ports.slice(0, 6).join(" ")} and ${host.open_ports.length - 6} more` : host.open_ports.join(" ") || "none") : <span className="muted">not enumerated</span>}</td>
            <td><LevelMark level={host.risk.level} score={host.risk.score} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Methods({ hosts }: { hosts: Host[] }) {
  const count = (method: string) => hosts.filter((h) => h.methods[method]?.responded).length;
  const exclusive = (method: string) => hosts.filter((h) => Object.entries(h.methods).every(([name, p]) => p.responded === (name === method)));
  return (
    <div tabIndex={0} className="overflow-x-auto">
      <div className="grid gap-3 p-4 sm:grid-cols-3">
        {([["arp", "ARP"], ["icmp", "ICMP echo"], ["tcp", "TCP connect"]] as const).map(([key, name]) => (
          <div key={key} className="rounded-md border border-line bg-deep p-3">
            <p className="muted text-xs">{name} found</p>
            <p className="text-2xl font-semibold">{count(key)}<span className="muted text-sm font-normal"> of {hosts.length}</span></p>
            <span aria-hidden className="mt-2 block h-1.5 rounded-full bg-raised"><span className="grow-x block h-full rounded-full bg-cyan" style={{ width: `${hosts.length ? (count(key) / hosts.length) * 100 : 0}%` }} /></span>
          </div>
        ))}
      </div>
      <div className="max-w-3xl space-y-1 px-4 pb-3 text-sm">
        {exclusive("arp").length > 0 && (
          <p>Only ARP found <span className="ident">{exclusive("arp").map((h) => h.ip).join(", ")}</span>. Its firewall can drop ICMP and TCP probes, but it must still answer ARP to use the local network.</p>
        )}
        <p className="muted">ARP does not cross routers, so it only works on the directly connected segment.</p>
      </div>
      <table className="data-table">
        <thead><tr><th>Address</th><th>MAC</th><th>ARP</th><th>ICMP echo</th><th>TCP connect</th></tr></thead>
        <tbody>
          {hosts.map((host) => (
            <tr key={host.asset_id}>
              <td className="ident">{host.ip}</td>
              <td className="ident">{host.mac ?? "not observed"}</td>
              {["arp", "icmp", "tcp"].map((m) => <td key={m}><Mark on={Boolean(host.methods[m]?.responded)} /></td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Metrics({ detail }: { detail: ScanDetail }) {
  const examined = detail.hosts.filter((h) => h.enumerated);
  const ports = examined.reduce((sum, h) => sum + h.open_ports.length, 0);
  const critical = detail.findings.filter((f) => f.severity === "critical");
  const confirmed = critical.filter((f) => f.grade === "confirmed").length;
  const checked = examined.length > 0 || detail.findings.length > 0;
  return (
    <section aria-label="Overview" className="flex flex-wrap items-center gap-x-7 gap-y-2">
      <Figure label="devices" value={detail.hosts.length} hint={`Devices observed in scan ${detail.scan.id}`} />
      <Figure label="open ports" value={examined.length ? ports : "none read"} hint={examined.length ? `On ${plural(examined.length, "device")}` : "No device was enumerated"} />
      <Figure label="findings" value={checked ? detail.findings.length : "not checked"} hint={checked ? "All evidence grades" : `Scan ${detail.scan.id} read no services`} />
      <Figure label="critical" value={checked ? critical.length : "not checked"} hint={critical.length ? `${confirmed} confirmed by check` : checked ? "None in this scan" : "No ports were examined"} tint={critical.length ? "text-critical" : ""} />
    </section>
  );
}

function Showing({ detail, latest, onScan }: { detail: ScanDetail; latest?: Scan; onScan?: (id: number) => void }) {
  const newer = latest && latest.id !== detail.scan.id && latest.status === "completed" ? latest : undefined;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      <p className="muted">
        Showing <span className="font-medium text-text">scan {detail.scan.id}</span>, {detail.scan.profile}, {detail.scan.finished_at ? new Date(detail.scan.finished_at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "not finished"}
      </p>
      {newer && (
        <button className="chip flex items-center gap-1.5 border-medium/60 bg-medium/10 text-medium transition-colors hover:bg-medium/20" onClick={() => onScan?.(newer.id)}>
          Newer: scan {newer.id}, {plural(newer.host_count, "device")}<ArrowRight size={11} aria-hidden />
        </button>
      )}
    </div>
  );
}

export function ScanProgress({ scan }: { scan: Scan }) {
  const percent = Math.round(scan.progress * 100);
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: EASE }} className="rounded-xl border border-cyan/40 bg-deep/95 px-4 py-3 shadow-2xl">
      <p className="flex items-center gap-2 text-sm font-medium"><Radar size={16} aria-hidden className="text-cyan" />Scan {scan.id} is running<span className="ml-auto tabular-nums text-cyan">{percent}%</span></p>
      <p className="muted text-xs">{scan.phase}. {plural(scan.targets, "target")}.</p>
      <div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised">
        <motion.div className="h-full rounded-full bg-cyan" initial={{ width: 0 }} animate={{ width: `${Math.max(3, percent)}%` }} transition={{ duration: 0.8, ease: EASE }} />
      </div>
      <div aria-hidden className="mt-1 h-0.5 overflow-hidden"><div className="working h-full w-1/3 bg-cyan/70" /></div>
    </motion.div>
  );
}

export function ChartView({ space, detail, changes, selected, latest, running, onSelect, onChanged, onFinding, onScan }: Props) {
  const [display, setDisplay] = useState<Display>(() => (window.innerWidth < 768 ? "table" : "chart"));
  const [arrangement, setArrangement] = useState<Arrangement>("address");
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState("");
  const [full, setFull] = useState(false);

  const visible = useMemo(() => (host: Host) => matches(host, query) && (!level || host.risk.level === level), [query, level]);
  const elements = useMemo(() => buildChart(detail, arrangement, visible, changes), [detail, arrangement, visible, changes]);
  const shown = detail.hosts.filter(visible);
  const host = detail.hosts.find((h) => h.asset_id === selected);
  const order = useMemo(() => [...shown].sort((a, b) => lastOctet(a.ip) - lastOctet(b.ip)).map((h) => h.asset_id), [shown]);
  const ghosts = elements.some((e) => e.classes.includes("missing"));

  useEffect(() => {
    if (!full) return;
    const leave = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape" || (event.target as Element).getAttribute?.("aria-expanded") === "true") return;
      if (selected !== null) onSelect(null);
      else setFull(false);
    };
    window.addEventListener("keydown", leave, true);
    return () => window.removeEventListener("keydown", leave, true);
  }, [full, selected, onSelect]);

  const notice = detail.hosts.length === 0 && ghosts;

  return (
    <div className="flex min-h-full flex-col">
      <PageHeader title="Network">
        <Metrics detail={detail} />
        <Segmented label="Display" value={display} onChange={setDisplay} items={[["chart", "Chart", Network], ["table", "Table", Table2], ["methods", "Discovery methods", Waypoints]]} />
      </PageHeader>
      <section aria-label="Topology" className={full ? "fixed inset-0 z-40 flex flex-col bg-ink" : "relative flex min-h-[26rem] flex-1 flex-col overflow-hidden border-t border-line bg-ink"}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line bg-deep/60 px-4 py-2 lg:px-6">
          <label className="relative">
            <Search size={14} aria-hidden className="muted absolute left-2.5 top-2.5" />
            <input className="field w-48 pl-8" type="search" placeholder="Search devices" aria-label="Search devices" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <Select label="Filter by priority" className="!w-40" value={level} onChange={setLevel} options={[{ value: "", label: "All priorities" }, ...LEVEL_ORDER.map((l) => ({ value: l, label: LEVEL_LABEL[l] }))]} />
          {display === "chart" && (
            <Select label="Arrange by" className="!w-44" value={arrangement} onChange={(v) => setArrangement(v as Arrangement)} options={[{ value: "address", label: "Arrange by address" }, { value: "role", label: "Arrange by role" }]} />
          )}
          {(query || level) && <span role="status" className="muted text-sm">{shown.length} of {detail.hosts.length} devices match</span>}
          <div className="ml-auto"><Showing detail={detail} latest={latest} onScan={onScan} /></div>
        </div>
        <div className="relative flex min-h-0 flex-1">
          <div className="relative flex min-w-0 flex-1 flex-col">
            {notice && (
              <div className="p-2">
                <Notice tone="warning" title="No devices answered">Devices seen before are drawn hatched. Not observed does not mean removed.</Notice>
              </div>
            )}
            {detail.hosts.length === 0 && !ghosts ? (
              <Empty title="No devices answered" icon={Radar}>Nothing replied to ICMP, TCP or ARP. Check that the lab machines are running on {detail.scope.interface}.</Empty>
            ) : display === "chart" ? (
              <div className="relative min-h-[22rem] flex-1">
                <motion.div key={full ? "full" : "inline"} className="absolute inset-0" initial={{ opacity: 0.4, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.35, ease: EASE }}>
                  <Topology elements={elements} viewKey={`${space}-${detail.scan.id}-${arrangement}`} selected={selected} order={order} onSelect={onSelect} running={Boolean(running)} full={full} onFull={() => setFull(!full)} />
                </motion.div>
                {running && <div className="absolute left-3 top-3 z-10 w-72"><ScanProgress scan={running} /></div>}
                {arrangement === "address" && <p className="muted pointer-events-none absolute bottom-3 left-4 max-w-[60%] text-xs">{detail.scope.cidr.endsWith("/32") ? `Scope ${detail.scope.cidr}. Segment membership inferred` : `${detail.scope.cidr} segment, inferred. Clockwise by address`}</p>}
              </div>
            ) : (
              <Swap id={display} className="min-h-0 flex-1 overflow-x-auto bg-surface">
                <div tabIndex={0}>{display === "table" ? <HostTable hosts={shown} selected={selected} onSelect={onSelect} /> : <Methods hosts={shown} />}</div>
              </Swap>
            )}
            {running && display !== "chart" && <div className="absolute bottom-3 left-3 z-10 w-72"><ScanProgress scan={running} /></div>}
          </div>
          <AnimatePresence>
            {host && (
              <motion.div key="inspector" initial={{ width: 0, opacity: 0 }} animate={{ width: "22rem", opacity: 1 }} exit={{ width: 0, opacity: 0 }} transition={{ duration: 0.38, ease: EASE }} className="relative shrink-0 overflow-hidden border-l border-line bg-deep max-[900px]:absolute max-[900px]:inset-y-0 max-[900px]:right-0 max-[900px]:z-20 max-[900px]:!w-full">
                <div className="absolute inset-y-0 right-0 flex w-[22rem] flex-col max-[900px]:w-full [&>aside]:flex-1">
                  <Inspector key={host.asset_id} space={space} host={host} findings={detail.findings.filter((f) => f.asset_id === host.asset_id)} onClose={() => onSelect(null)} onChanged={onChanged} onFinding={onFinding} />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>
    </div>
  );
}
