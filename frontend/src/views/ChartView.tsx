import { Clock3, DoorOpen, MonitorSmartphone, Network, Radar, Search, ShieldAlert, Siren, Table2, Waypoints } from "lucide-react";
import { useMemo, useState } from "react";
import { PageHeader, Segmented, Stat } from "../design/layout";
import { Empty, LevelMark, Notice } from "../design/marks";
import { LEVEL_LABEL, LEVEL_ORDER, plural } from "../format";
import { buildChart, hostName, lastOctet, matches, type Arrangement } from "../graph/chart";
import { Legend, Topology } from "../graph/Topology";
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
            <td><span className="ident">{host.mac ?? "not observed"}</span><span className="muted block text-xs">{host.vendor}</span></td>
            <td>{host.role.role}<span className="muted block text-xs">{host.role.certainty}</span></td>
            <td className="ident">{host.enumerated ? host.open_ports.join(" ") || "none" : <span className="muted">not enumerated</span>}</td>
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
    <div>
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

function Metrics({ detail, latest }: { detail: ScanDetail; latest?: Scan }) {
  const examined = detail.hosts.filter((h) => h.enumerated);
  const ports = examined.reduce((sum, h) => sum + h.open_ports.length, 0);
  const critical = detail.findings.filter((f) => f.severity === "critical");
  const confirmed = critical.filter((f) => f.grade === "confirmed").length;
  const last = latest ?? detail.scan;
  const checked = examined.length > 0 || detail.findings.length > 0;
  return (
    <section aria-label="Overview" className="stagger grid grid-cols-2 gap-2 px-4 pb-2 md:grid-cols-3 lg:grid-cols-5 lg:px-6">
      <Stat icon={MonitorSmartphone} label="Devices observed" value={detail.hosts.length} hint={`in scan ${detail.scan.id}`} />
      <Stat icon={DoorOpen} label="Open ports" value={examined.length ? ports : "none read"} hint={examined.length ? `on ${plural(examined.length, "device")}` : "no device was enumerated"} />
      <Stat icon={ShieldAlert} label="Total findings" value={checked ? detail.findings.length : "not checked"} hint={checked ? "all evidence grades" : `scan ${detail.scan.id} read no services`} tint="text-high" />
      <Stat icon={Siren} label="Critical severity" value={checked ? critical.length : "not checked"} hint={critical.length ? `${confirmed} confirmed by check` : checked ? "none in this scan" : "no ports were examined"} tint="text-rose" />
      <div className="max-lg:col-span-2 [&>div]:h-full">
        <Stat icon={Clock3} label="Latest scan" value={last.status ?? "not recorded"} hint={`Scan ${last.id}${last.profile ? `, ${last.profile}` : ""}`} tint="text-ok" />
      </div>
    </section>
  );
}

export function ScanProgress({ scan }: { scan: Scan }) {
  return (
    <div className="enter rounded-lg border border-cyan/50 bg-deep/95 px-4 py-3 shadow-xl">
      <p className="flex items-center gap-2 text-sm font-semibold"><Radar size={16} aria-hidden className="text-cyan" />Scan {scan.id} is running</p>
      <p className="muted text-xs">{scan.phase}. {Math.round(scan.progress * 100)}% of {plural(scan.targets, "target")}.</p>
      <div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised">
        <div className="h-full rounded-full bg-cyan transition-[width] duration-700" style={{ width: `${Math.max(3, scan.progress * 100)}%` }} />
      </div>
      <div aria-hidden className="mt-1 h-0.5 overflow-hidden"><div className="working h-full w-1/3 bg-cyan/70" /></div>
    </div>
  );
}

export function ChartView({ space, detail, changes, selected, latest, running, onSelect, onChanged, onFinding }: Props) {
  const [display, setDisplay] = useState<Display>(() => (window.innerWidth < 768 ? "table" : "chart"));
  const [arrangement, setArrangement] = useState<Arrangement>("address");
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState("");

  const visible = useMemo(() => (host: Host) => matches(host, query) && (!level || host.risk.level === level), [query, level]);
  const elements = useMemo(() => buildChart(detail, arrangement, visible, changes), [detail, arrangement, visible, changes]);
  const shown = detail.hosts.filter(visible);
  const host = detail.hosts.find((h) => h.asset_id === selected);
  const order = useMemo(() => [...shown].sort((a, b) => lastOctet(a.ip) - lastOctet(b.ip)).map((h) => h.asset_id), [shown]);
  const ghosts = elements.some((e) => e.classes.includes("missing"));

  return (
    <div tabIndex={0} className="flex h-full min-h-0 flex-col overflow-auto">
      <PageHeader title="Network overview" description={`What answered inside ${detail.scope.cidr}, seen from this sensor`}>
        <Segmented label="Display" value={display} onChange={setDisplay} items={[["chart", "Chart", Network], ["table", "Table", Table2], ["methods", "Discovery methods", Waypoints]]} />
      </PageHeader>
      <Metrics detail={detail} latest={latest} />
      <div className={`grid min-h-[30rem] flex-1 gap-3 px-4 pb-2 lg:px-6 ${host ? "lg:grid-cols-[minmax(0,1fr)_23rem]" : ""}`}>
        <section aria-label="Topology" className="panel relative flex min-h-[30rem] min-w-0 flex-col overflow-hidden">
          <div className="panel-head !py-1.5">
            {display === "chart" && (
              <label className="flex items-center gap-2 text-sm">
                <span className="muted">Arrange by</span>
                <select className="field w-auto" value={arrangement} onChange={(e) => setArrangement(e.target.value as Arrangement)}>
                  <option value="address">address</option>
                  <option value="role">role</option>
                </select>
              </label>
            )}
            {(query || level) && <span role="status" className="muted text-sm">{shown.length} of {detail.hosts.length} devices match</span>}
            <label className="relative ml-auto">
              <Search size={14} aria-hidden className="muted absolute left-2.5 top-2.5" />
              <input className="field w-56 pl-8" type="search" placeholder="Address, name, port, service" aria-label="Search devices" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <select className="field w-auto" aria-label="Filter by priority" value={level} onChange={(e) => setLevel(e.target.value)}>
              <option value="">All priorities</option>
              {LEVEL_ORDER.map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}
            </select>
          </div>
          {detail.hosts.length === 0 && ghosts && (
            <div className="p-3">
              <Notice tone="warning" title="No devices answered">Devices seen before are drawn hatched. Not observed does not mean removed.</Notice>
            </div>
          )}
          {running && <div className="absolute bottom-12 right-3 z-10 w-72"><ScanProgress scan={running} /></div>}
          {detail.hosts.length === 0 && !ghosts ? (
            <Empty title="No devices answered" icon={Radar}>Nothing replied to ICMP, TCP or ARP. Check that the lab machines are running on {detail.scope.interface}.</Empty>
          ) : display === "chart" ? (
            <>
              <div className="min-h-0 flex-1">
                <Topology elements={elements} viewKey={`${space}-${detail.scan.id}-${arrangement}-${Boolean(host)}`} selected={selected} order={order} onSelect={onSelect} />
              </div>
              <Legend />
            </>
          ) : (
            <div key={display} tabIndex={0} className="enter min-h-0 flex-1 overflow-auto">
              {display === "table" ? <HostTable hosts={shown} selected={selected} onSelect={onSelect} /> : <Methods hosts={shown} />}
            </div>
          )}
        </section>
        {host && (
          <div className="slide-in panel flex min-h-[30rem] flex-col overflow-hidden lg:max-h-[44rem] [&>aside]:flex-1">
            <Inspector key={host.asset_id} space={space} host={host} findings={detail.findings.filter((f) => f.asset_id === host.asset_id)} onClose={() => onSelect(null)} onChanged={onChanged} onFinding={onFinding} />
          </div>
        )}
      </div>
    </div>
  );
}
