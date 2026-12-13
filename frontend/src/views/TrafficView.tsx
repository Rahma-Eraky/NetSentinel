import { Activity, AudioWaveform, Cable, Check, Copy, Download, FileDigit, HardDrive, ListTree, Network, Search, ShieldAlert, Sparkles, Trash2, Upload, Users } from "lucide-react";
import { useState } from "react";
import { api, useResource } from "../api";
import { BarGroups } from "../design/charts";
import { PageHeader, Stat, Tabs } from "../design/layout";
import { Empty, Loading, Notice } from "../design/marks";
import { plural, seconds, size, when } from "../format";
import type { AnomalyResult, CaptureBrief, CaptureDetail, Conversation, Space } from "../types";
import { AnomalyView } from "./AnomalyView";
import { TrafficTimeline } from "./TrafficTimeline";

const MAX_BYTES = 50 * 1024 * 1024;
type Tab = "detections" | "anomalies" | "conversations" | "hosts";

function Detections({ detail, focus, onFocus }: { detail: CaptureDetail; focus: number | null; onFocus: (index: number | null) => void }) {
  if (detail.summary.detections.length === 0) {
    return <p className="muted panel p-4">None of the traffic rules matched. That does not show the traffic was harmless.</p>;
  }
  return (
    <ul className="stagger grid items-start gap-3 xl:grid-cols-2">
      {detail.summary.detections.map((d, i) => (
        <li key={i} className={`panel space-y-2 border-l-4 p-4 ${d.level === "alert" ? "border-l-high" : "border-l-medium"} ${focus === i ? "bg-raised" : ""}`}>
          <h3 className="flex items-start gap-2">
            <ShieldAlert size={17} aria-hidden className={`mt-0.5 shrink-0 ${d.level === "alert" ? "text-high" : "text-medium"}`} />
            {d.title}
          </h3>
          {d.from && <p className="muted text-sm">{when(d.from)}</p>}
          <p className="ident break-all rounded-md border border-line bg-deep p-2">{d.evidence}</p>
          <p className="text-sm"><span className="muted">Rule: </span>{d.rule}</p>
          <p className="muted text-sm">{d.caveat}</p>
          {d.from && d.to && <button className="btn" aria-pressed={focus === i} onClick={() => onFocus(focus === i ? null : i)}>{focus === i ? "Stop highlighting" : "Highlight on the timeline"}</button>}
        </li>
      ))}
    </ul>
  );
}

function Filter({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="relative ml-auto">
      <Search size={14} aria-hidden className="muted absolute left-2.5 top-2.5" />
      <input className="field w-56 pl-8" type="search" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function Conversations({ detail }: { detail: CaptureDetail }) {
  const { conversations, conversation_count: total } = detail.summary;
  const [query, setQuery] = useState("");
  const [by, setBy] = useState<"bytes" | "packets" | null>(null);
  const text = (c: Conversation) => `${c.client} ${c.server} ${c.protocol}/${c.port ?? ""}`.toLowerCase();
  const matching = conversations.filter((c) => text(c).includes(query.toLowerCase()));
  const shown = by ? [...matching].sort((a, b) => b[by] - a[by]) : matching;
  const peak = Math.max(1, ...conversations.map((c) => c.bytes));
  const sortable = (key: "bytes" | "packets", title: string) => (
    <th aria-sort={by === key ? "descending" : undefined}><button className="sort" onClick={() => setBy(by === key ? null : key)}>{title}{by === key ? " ↓" : ""}</button></th>
  );
  return (
    <section className="panel overflow-hidden">
      <div className="panel-head">
        <h3>{plural(shown.length, "conversation")}</h3>
        <Filter label="Filter conversations" value={query} onChange={setQuery} />
      </div>
      <div tabIndex={0} className="max-h-[32rem] overflow-auto">
        <table className="data-table">
          <thead><tr><th>Client</th><th>Server</th><th>Service</th>{sortable("packets", "Packets")}{sortable("bytes", "Bytes")}<th>Connections</th></tr></thead>
          <tbody>
            {shown.map((c, i) => (
              <tr key={i}>
                <td className="ident">{c.client}</td>
                <td className="ident">{c.server}</td>
                <td className="ident whitespace-nowrap">{c.protocol}{c.port !== null ? `/${c.port}` : ""}</td>
                <td className="ident">{c.packets}</td>
                <td className="ident whitespace-nowrap">
                  {size(c.bytes)}
                  <span aria-hidden className="mt-1 block h-1 w-28 rounded-full bg-deep"><span className="block h-full rounded-full bg-cyan/70" style={{ width: `${(c.bytes / peak) * 100}%` }} /></span>
                </td>
                <td className="text-sm whitespace-nowrap">{c.protocol === "TCP" && c.syn > 0 ? `${c.accepted} accepted, ${c.refused} refused of ${c.syn}` : <span className="muted">not seen starting</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {total > conversations.length && <p className="muted p-3 text-sm">Showing the {conversations.length} largest of {total}.</p>}
    </section>
  );
}

function Hosts({ detail, onDevice }: { detail: CaptureDetail; onDevice: (assetId: number) => void }) {
  const [query, setQuery] = useState("");
  const shown = detail.summary.endpoints.filter((e) => `${e.ip} ${e.mac ?? ""} ${e.inventory?.label ?? ""}`.toLowerCase().includes(query.toLowerCase()));
  const peak = Math.max(1, ...detail.summary.endpoints.map((e) => e.bytes_sent));
  return (
    <div className="grid items-start gap-3 2xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <section className="panel overflow-hidden">
        <div className="panel-head">
          <h3>{plural(shown.length, "address", "addresses")}</h3>
          <Filter label="Filter hosts" value={query} onChange={setQuery} />
        </div>
        <div tabIndex={0} className="max-h-[32rem] overflow-auto">
          <table className="data-table">
            <thead><tr><th>Address</th><th>MAC</th><th>Sent</th><th>Received</th><th>In inventory</th></tr></thead>
            <tbody>
              {shown.map((e) => (
                <tr key={e.ip}>
                  <td className="ident">{e.ip}</td>
                  <td className="ident">{e.mac ?? ""}</td>
                  <td className="ident whitespace-nowrap">
                    {e.sent}, {size(e.bytes_sent)}
                    <span aria-hidden className="mt-1 block h-1 w-28 rounded-full bg-deep"><span className="block h-full rounded-full bg-cyan/70" style={{ width: `${(e.bytes_sent / peak) * 100}%` }} /></span>
                  </td>
                  <td className="ident">{e.received}</td>
                  <td>
                    {e.inventory ? (
                      <>
                        <button className="text-cyan underline underline-offset-4" onClick={() => onDevice(e.inventory!.asset_id)}>{e.inventory.label ?? "Open device"}</button>
                        {e.mac && e.inventory.mac && e.mac !== e.inventory.mac && <span className="block text-xs text-medium">different MAC than scanned</span>}
                      </>
                    ) : <span className="muted">not scanned</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {detail.summary.dns_names.length > 0 && (
        <section className="panel p-4">
          <h3>Names asked for</h3>
          <ul tabIndex={0} className="mt-2 max-h-96 space-y-1 overflow-auto">
            {detail.summary.dns_names.map((n) => <li key={n.name} className="flex justify-between gap-3"><span className="ident min-w-0 break-all">{n.name}</span><span className="muted ident">{n.count}</span></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}

function Fingerprint({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-md border border-line bg-deep px-3 py-1.5">
      <FileDigit size={15} aria-hidden className="shrink-0 text-cyan" />
      <p className="ident min-w-0 flex-1 break-all text-xs"><span className="muted">SHA-256 </span>{value}</p>
      {navigator.clipboard && (
        <button className="btn btn-icon" aria-label="Copy the SHA-256" title="Copy" onClick={() => navigator.clipboard.writeText(value).then(() => setCopied(true), () => setCopied(false))}>
          {copied ? <Check size={14} className="text-ok" /> : <Copy size={14} />}
        </button>
      )}
    </div>
  );
}

export function TrafficView({ space, onDevice }: { space: Space; onDevice: (assetId: number) => void }) {
  const list = useResource<CaptureBrief[]>(`/${space}/captures`);
  const [chosen, setChosen] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>("detections");
  const [focus, setFocus] = useState<number | null>(null);
  const [baselineChoice, setBaseline] = useState<number | null | undefined>(undefined);
  const [problem, setProblem] = useState("");
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState("");
  const captures = list.data ?? [];
  const current = captures.find((c) => c.id === chosen) ?? captures[0];
  const detail = useResource<CaptureDetail>(current ? `/${space}/captures/${current.id}` : null);
  const demoBaseline = space === "demo" ? captures.find((c) => c.name.includes("baseline") && c.id !== current?.id)?.id : undefined;
  const baseline = baselineChoice === undefined ? (demoBaseline ?? null) : baselineChoice === current?.id ? null : baselineChoice;
  const anomaly = useResource<AnomalyResult>(current && baseline ? `/${space}/captures/${current.id}/anomalies?baseline=${baseline}` : null);

  const open = (id: number | null) => {
    setChosen(id);
    setFocus(null);
    setSaved("");
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    setProblem("");
    if (file.size > MAX_BYTES) return setProblem(`${file.name} is ${size(file.size)}. The import limit is 50 MB. Capture for a shorter time or with a smaller snap length.`);
    setBusy(file.name);
    try {
      const name = file.name.replace(/[^\w .()-]/g, "_").slice(-120);
      const created = await api.upload<CaptureBrief>(`/${space}/captures?name=${encodeURIComponent(name)}`, file);
      open(created.id);
      list.reload();
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setBusy("");
    }
  };

  const remove = async (capture: CaptureBrief) => {
    if (!window.confirm(`Delete the analysis of ${capture.name}?`)) return;
    await api.remove(`/${space}/captures/${capture.id}`).then(() => { open(null); list.reload(); }, (e: Error) => setProblem(e.message));
  };

  const exportJson = () => {
    const name = `netsentinel-traffic-${current.id}.json`;
    api.download(`/${space}/captures/${current.id}`, name).then(() => setSaved(name), (e: Error) => setProblem(e.message));
  };

  const data = detail.data;
  return (
    <div tabIndex={0} className="h-full overflow-auto">
      <PageHeader title="Traffic analytics" description="Captures analysed on this computer. Only headers and counts are kept.">
        {space === "live" && (
          <label className="btn btn-primary cursor-pointer focus-within:outline-2 focus-within:outline-cyan">
            <Upload size={14} />Import pcap
            <input type="file" className="sr-only" accept=".pcap,.pcapng,.cap" disabled={Boolean(busy)} onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
        )}
      </PageHeader>
      <div className="grid items-start gap-3 px-4 pb-4 lg:px-6 xl:grid-cols-[17rem_minmax(0,1fr)]">
        <section aria-label="Captures" className="panel overflow-hidden xl:sticky xl:top-3">
          <div className="panel-head"><AudioWaveform size={16} aria-hidden className="text-cyan" /><h2>Captures</h2></div>
          {busy && <Loading what={`analysis of ${busy}`} />}
          {list.loading && <Loading what="captures" />}
          {problem && <div className="p-2"><Notice tone="error" title="Import failed">{problem}</Notice></div>}
          <ul className="max-h-72 space-y-1 overflow-auto p-2 xl:max-h-[32rem]">
            {captures.map((c) => (
              <li key={c.id}>
                <button aria-current={c.id === current?.id} onClick={() => open(c.id)} className={`w-full rounded-md border px-3 py-2 text-left transition-colors ${c.id === current?.id ? "border-cyan bg-raised" : "border-transparent hover:bg-raised/60"}`}>
                  <span className="block break-words font-medium">{c.name}</span>
                  <span className="muted block text-xs">{plural(c.packets, "packet")} over {seconds(c.duration)}. {plural(c.detections, "detection")}.</span>
                  {c.synthetic && <span className="mt-1 inline-block rounded-sm border border-dashed border-medium px-1.5 text-xs text-medium">synthetic</span>}
                </button>
              </li>
            ))}
          </ul>
        </section>
        <div className="min-w-0 space-y-3">
          {list.error && <Notice tone="error" title="Could not load captures">{list.error.message}</Notice>}
          {!current && !list.loading && !list.error && (
            <Empty title="No capture imported" icon={Cable}>
              <p>Import a pcap or pcapng file taken on a network you are authorised to monitor.</p>
            </Empty>
          )}
          {detail.error && <Notice tone="error" title="Could not open the capture">{detail.error.message}</Notice>}
          {current && !data && !detail.error && <Loading what="capture" />}
          {data && (
            <div key={data.id} className="enter space-y-3">
              <header className="panel space-y-3 p-4">
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="min-w-0 break-all">{data.name}</h2>
                  <span className="muted text-sm">{when(data.start)}</span>
                  <div className="ml-auto flex gap-2">
                    <button className="btn" onClick={exportJson}><Download size={14} />JSON</button>
                    {space === "live" && <button className="btn" onClick={() => remove(current)}><Trash2 size={14} />Delete</button>}
                  </div>
                </div>
                <Fingerprint key={data.sha256} value={data.sha256} />
                {saved && <Notice tone="success">Saved {saved} to your downloads.</Notice>}
              </header>
              {data.summary.truncated && <Notice tone="warning">Only the first {data.summary.packets} packets were analysed.</Notice>}
              <div className="stagger grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat icon={Activity} label="Packets" value={data.summary.packets} hint={`over ${seconds(data.summary.duration)}`} />
                <Stat icon={HardDrive} label="On the wire" value={size(data.summary.bytes)} hint="total size of frames" />
                <Stat icon={ListTree} label="Conversations" value={data.summary.conversation_count} hint={`${plural(data.summary.endpoints.length, "address", "addresses")} seen`} />
                <Stat icon={ShieldAlert} label="Rule detections" value={data.summary.detections.length} hint={data.summary.detections.length ? "listed below" : "no rule matched"} tint={data.summary.detections.length ? "text-high" : "text-cyan"} />
              </div>
              <div className="grid items-start gap-3 2xl:grid-cols-[minmax(0,3fr)_minmax(16rem,1fr)]">
                <TrafficTimeline key={data.id} detail={data} windows={anomaly.data?.windows ?? []} focus={focus} />
                <section className="panel p-4">
                  <h3 className="mb-2 flex items-center gap-2"><Network size={16} aria-hidden className="text-cyan" />Packets by protocol</h3>
                  <BarGroups label="Packets by protocol" groups={[{ title: "", bars: Object.entries(data.summary.protocols).map(([name, value]) => ({ name, value, color: "#22d3ee" })) }]} />
                </section>
              </div>
              <Tabs label="Capture analysis" value={tab} onChange={setTab} items={[["detections", "Detections", ShieldAlert], ["anomalies", "Unusual activity", Sparkles], ["conversations", "Conversations", ListTree], ["hosts", "Hosts", Users]]} />
              <div role="tabpanel" key={tab} className="enter">
                {tab === "detections" && <Detections detail={data} focus={focus} onFocus={setFocus} />}
                {tab === "anomalies" && (
                  <AnomalyView capture={data} others={captures.filter((c) => c.id !== current.id)} baseline={baseline} onBaseline={setBaseline} result={anomaly.data} error={anomaly.error?.message} loading={anomaly.loading} />
                )}
                {tab === "conversations" && <Conversations detail={data} />}
                {tab === "hosts" && <Hosts detail={data} onDevice={onDevice} />}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
