import { X } from "lucide-react";
import { useState } from "react";
import { api, useResource } from "../api";
import { GradeMark, LevelMark, Notice } from "../design/marks";
import { when , priorityBand } from "../format";
import type { Finding, Host, Observation, Space } from "../types";

const TABS = ["Evidence", "Ports", "Findings", "History"] as const;
const METHOD_NAMES: Record<string, string> = { arp: "ARP", icmp: "ICMP echo", tcp: "TCP connect" };

function probeText(name: string, probe: Host["methods"][string]): string {
  if (!probe.responded) return probe.state ? `no fresh reply (cached ${probe.state.toLowerCase()} entry)` : "no reply";
  if (name === "icmp") return `replied, TTL ${probe.ttl ?? "?"}, ${probe.rtt_ms ?? "?"} ms`;
  if (name === "tcp") return `port ${probe.port}: ${probe.reply}`;
  return "answered neighbour resolution";
}

interface Props {
  space: Space;
  host: Host;
  findings: Finding[];
  onClose: () => void;
  onChanged: () => void;
  onFinding: (id: number) => void;
}

export function Inspector({ space, host, findings, onClose, onChanged, onFinding }: Props) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Evidence");
  const [error, setError] = useState("");
  const history = useResource<Observation[]>(tab === "History" ? `/${space}/assets/${host.asset_id}/history` : null);

  const save = (body: { label?: string; importance?: number }) =>
    api.patch(`/${space}/assets/${host.asset_id}`, body).then(
      () => {
        setError("");
        onChanged();
      },
      (e: Error) => setError(e.message),
    );

  return (
    <aside aria-label={`Device ${host.ip}`} className="flex min-h-0 flex-col bg-slate">
      <header className="border-b border-contour p-3">
        <div className="flex items-start justify-between gap-2">
          <h2 className="ident text-2xl">{host.ip}</h2>
          <button className="btn btn-icon" onClick={onClose} aria-label="Close device panel"><X size={16} /></button>
        </div>
        <p className="muted">{host.label || host.hostname || "No name observed"}</p>
        <div className="mt-2"><LevelMark level={host.risk.level} score={host.risk.score} /></div>
        <dl className="mt-3 grid grid-cols-[6rem_1fr] gap-x-2 gap-y-1 text-sm">
          <dt className="muted">MAC</dt>
          <dd className="ident">{host.mac ?? "not observed"}</dd>
          <dt className="muted">Vendor</dt>
          <dd>{host.vendor ?? "unknown"}</dd>
          <dt className="muted">Role</dt>
          <dd>
            {host.role.role}, {host.role.certainty}
            <span className="muted block text-xs">{host.role.basis}</span>
          </dd>
          <dt className="muted">System</dt>
          <dd>{host.os_matches[0] ? `${host.os_matches[0].name}, estimate ${host.os_matches[0].accuracy}%` : "not fingerprinted"}</dd>
        </dl>
      </header>

      <div role="tablist" aria-label="Device details" className="flex border-b border-contour">
        {TABS.map((name) => (
          <button key={name} role="tab" aria-selected={tab === name} onClick={() => setTab(name)} className={`flex-1 border-b-2 px-2 py-2 text-sm ${tab === name ? "border-teal text-chalk" : "border-transparent text-pencil hover:text-chalk"}`}>
            {name}
            {name === "Findings" && findings.length > 0 && <span className="ident ml-1">{findings.length}</span>}
          </button>
        ))}
      </div>

      <div role="tabpanel" tabIndex={0} className="min-h-0 flex-1 overflow-auto p-3 text-sm">
        {tab === "Evidence" && (
          <>
            <h3>How it was found</h3>
            <ul className="mt-2 divide-y divide-contour/60">
              {["arp", "icmp", "tcp"].map((name) => {
                const probe = host.methods[name] ?? { responded: false };
                return (
                  <li key={name} className="flex gap-3 py-1.5">
                    <span aria-hidden className={`mt-1.5 size-2.5 shrink-0 border ${probe.responded ? "border-teal bg-teal" : "border-pencil"}`} />
                    <span className="w-24 shrink-0">{METHOD_NAMES[name]}</span>
                    <span className="muted">{probeText(name, probe)}</span>
                  </li>
                );
              })}
            </ul>
            <p className="muted mt-3 text-xs">First seen {when(host.first_seen)}. Last seen {when(host.last_seen)}.</p>
            <form
              key={`${host.asset_id}-${host.label}`}
              className="mt-5 space-y-3 border-t border-contour pt-3"
              onSubmit={(event) => {
                event.preventDefault();
                save({ label: new FormData(event.currentTarget).get("label") as string });
              }}
            >
              <label className="block">
                <span className="muted">Your name for this device</span>
                <span className="mt-1 flex gap-2">
                  <input name="label" className="field" defaultValue={host.label ?? ""} maxLength={60} />
                  <button className="btn">Save name</button>
                </span>
              </label>
              <label className="block">
                <span className="muted">Importance to you, used in priority scores</span>
                <select className="field mt-1" value={host.importance} onChange={(e) => save({ importance: Number(e.target.value) })}>
                  <option value={1}>Low, subtracts 1.0</option>
                  <option value={2}>Normal</option>
                  <option value={3}>High, adds 1.0</option>
                </select>
              </label>
              {error && <Notice tone="error">{error}</Notice>}
            </form>
          </>
        )}

        {tab === "Ports" && !host.enumerated && <Notice title="Ports are unknown">This snapshot did not enumerate the device. Run a profile with a port scan.</Notice>}
        {tab === "Ports" && host.enumerated && (
          <>
            <ul className="divide-y divide-contour/60">
              {host.ports.map((port) => (
                <li key={`${port.protocol}${port.port}`} className="py-2">
                  <p className="flex items-baseline justify-between gap-2">
                    <span className="ident font-semibold">{port.protocol}/{port.port}</span>
                    <span className={port.state === "open" ? "text-teal" : "muted"}>{port.state}, {port.reason}</span>
                  </p>
                  <p>{port.service ?? "unidentified"} <span className="ident muted">{[port.product, port.version, port.extra_info].filter(Boolean).join(" ")}</span></p>
                  {port.scripts.map((s) => (
                    <pre key={s.id} className="ident mt-1 overflow-auto whitespace-pre-wrap break-all border-l border-contour pl-2 text-xs muted">{s.id}: {s.output}</pre>
                  ))}
                </li>
              ))}
            </ul>
            <p className="muted mt-3 text-xs">Ports not listed here but inside the scanned range <span className="ident break-all">{String(host.scanned_ports.tcp ?? host.scanned_ports.udp ?? "")}</span> were closed or filtered.</p>
          </>
        )}

        {tab === "Findings" && (
          findings.length ? (
            <ul className="divide-y divide-contour/60">
              {findings.map((finding) => (
                <li key={finding.id}>
                  <button className="block w-full py-2 text-left hover:bg-raised" onClick={() => onFinding(finding.id)}>
                    <span className="block font-medium">{finding.title}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-3">
                      <LevelMark level={priorityBand(finding.score)} score={finding.score} />
                      <GradeMark grade={finding.grade} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">{host.enumerated ? "No findings from the checks and lookups that ran. That is not proof of safety." : "Nothing to assess until the device is enumerated."}</p>
          )
        )}

        {tab === "History" && (
          <>
            {history.loading && <p className="muted">Loading history</p>}
            {history.error && <Notice tone="error">{history.error.message}</Notice>}
            <ol className="space-y-2">
              {history.data?.map((o) => (
                <li key={o.scan_id} className="border-l border-contour pl-3">
                  <p>Scan <span className="ident">{o.scan_id}</span>, {when(o.at)}</p>
                  <p className="muted">
                    <span className="ident">{o.ip}</span> answered {o.methods.map((m) => m.toUpperCase()).join(", ")}
                  </p>
                  <p className="ident muted">{o.enumerated ? o.open_ports.join(" ") || "no open ports" : "not enumerated"}</p>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </aside>
  );
}
