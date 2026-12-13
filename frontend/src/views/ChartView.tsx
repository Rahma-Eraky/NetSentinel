import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Empty, LevelMark, Notice } from "../design/marks";
import { LEVEL_LABEL, LEVEL_ORDER } from "../format";
import { buildChart, hostName, lastOctet, matches, type Arrangement } from "../graph/chart";
import { Legend, Topology } from "../graph/Topology";
import type { ChangeEvent, Host, ScanDetail, Space } from "../types";
import { Inspector } from "./Inspector";

type Display = "chart" | "table" | "methods";

interface Props {
  space: Space;
  detail: ScanDetail;
  changes: ChangeEvent[];
  selected: number | null;
  onSelect: (assetId: number | null) => void;
  onChanged: () => void;
  onFinding: (id: number) => void;
}

function Mark({ on }: { on: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden className={`size-2.5 border ${on ? "border-teal bg-teal" : "border-pencil"}`} />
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
            <td><button className="ident font-semibold underline-offset-4 hover:underline">{host.ip}</button></td>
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
      <div className="max-w-3xl space-y-1 p-3 text-sm">
        <p>ARP found {count("arp")}, ICMP echo found {count("icmp")} and TCP connect found {count("tcp")} of {hosts.length} observed devices.</p>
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

export function ChartView({ space, detail, changes, selected, onSelect, onChanged, onFinding }: Props) {
  const [display, setDisplay] = useState<Display>(() => (window.innerWidth < 768 ? "table" : "chart"));
  const [arrangement, setArrangement] = useState<Arrangement>("address");
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState("");

  const visible = useMemo(() => (host: Host) => matches(host, query) && (!level || host.risk.level === level), [query, level]);
  const elements = useMemo(() => buildChart(detail, arrangement, visible, changes), [detail, arrangement, visible, changes]);
  const shown = detail.hosts.filter(visible);
  const host = detail.hosts.find((h) => h.asset_id === selected);
  const order = useMemo(() => [...shown].sort((a, b) => lastOctet(a.ip) - lastOctet(b.ip)).map((h) => h.asset_id), [shown]);

  return (
    <div className={`grid h-full min-h-0 ${host ? "grid-rows-[1fr_minmax(0,55%)] lg:grid-cols-[1fr_22rem] lg:grid-rows-1" : ""}`}>
      <div className="flex min-h-0 min-w-0 flex-col">
        <div className="flex flex-wrap items-center gap-2 border-b border-contour px-3 py-2">
          <div role="group" aria-label="Display" className="flex">
            {(["chart", "table", "methods"] as Display[]).map((d) => (
              <button key={d} className={`btn -ml-px first:ml-0 ${display === d ? "relative border-teal text-teal" : ""}`} aria-pressed={display === d} onClick={() => setDisplay(d)}>
                {{ chart: "Chart", table: "Table", methods: "Discovery methods" }[d]}
              </button>
            ))}
          </div>
          {display === "chart" && (
            <label className="flex items-center gap-2 text-sm">
              <span className="muted">Arrange by</span>
              <select className="field w-auto" value={arrangement} onChange={(e) => setArrangement(e.target.value as Arrangement)}>
                <option value="address">address</option>
                <option value="role">role</option>
              </select>
            </label>
          )}
          <label className="relative ml-auto">
            <Search size={14} aria-hidden className="muted absolute left-2 top-2.5" />
            <input className="field w-56 pl-7" type="search" placeholder="Address, name, port, service" aria-label="Search devices" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <select className="field w-auto" aria-label="Filter by priority" value={level} onChange={(e) => setLevel(e.target.value)}>
            <option value="">All priorities</option>
            {LEVEL_ORDER.map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}
          </select>
          {(query || level) && <span role="status" className="muted text-sm">{shown.length} of {detail.hosts.length} devices match</span>}
        </div>
        {detail.hosts.length === 0 && elements.some((e) => e.classes.includes("missing")) && (
          <Notice tone="warning" title="No devices answered">Devices seen before are drawn hatched. Not observed does not mean removed.</Notice>
        )}
        {detail.hosts.length === 0 && !elements.some((e) => e.classes.includes("missing")) ? (
          <Empty title="No devices answered">Nothing replied to ICMP, TCP or ARP. Check that the lab machines are running on {detail.scope.interface}.</Empty>
        ) : display === "chart" ? (
          <>
            <div className="min-h-0 flex-1">
              <Topology elements={elements} viewKey={`${space}-${detail.scan.id}-${arrangement}-${Boolean(host)}`} selected={selected} order={order} onSelect={onSelect} />
            </div>
            <Legend />
          </>
        ) : (
          <div tabIndex={0} className="min-h-0 flex-1 overflow-auto">
            {display === "table" ? <HostTable hosts={shown} selected={selected} onSelect={onSelect} /> : <Methods hosts={shown} />}
          </div>
        )}
      </div>
      {host && (
        <div className="min-h-0 border-t border-contour lg:border-l lg:border-t-0 flex flex-col [&>aside]:flex-1">
          <Inspector key={host.asset_id} space={space} host={host} findings={detail.findings.filter((f) => f.asset_id === host.asset_id)} onClose={() => onSelect(null)} onChanged={onChanged} onFinding={onFinding} />
        </div>
      )}
    </div>
  );
}
