import { HOSTED } from "../hosted";
import { Cable, Check, Copy, Download, FileDigit, ListTree, Search, ShieldAlert, Sparkles, Trash2, Upload, Users } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { api, useResource } from "../api";
import { Donut } from "../design/charts";
import { Figure, PageHeader, Tabs } from "../design/layout";
import { Collapse, EASE, Swap, toast } from "../design/motion";
import { Empty, Loading, Notice } from "../design/marks";
import { plural, seconds, size, when } from "../format";
import type { AnomalyResult, CaptureBrief, CaptureDetail, Conversation, Space } from "../types";
import { AnomalyView } from "./AnomalyView";
import { Playback } from "./Playback";

const MAX_BYTES = 50 * 1024 * 1024;
const PALETTE = ["#20c9df", "#60a5fa", "#10b981", "#eab308", "#94a3b8", "#f472b6"];
type Tab = "detections" | "anomalies" | "conversations" | "hosts";

function Detections({ detail, focus, onFocus }: { detail: CaptureDetail; focus: number | null; onFocus: (index: number | null) => void }) {
  if (detail.summary.detections.length === 0) {
    return <p className="muted panel p-4">None of the traffic rules matched. That does not show the traffic was harmless.</p>;
  }
  return (
    <>
    <p className="muted mb-2 flex items-center gap-2 text-sm"><span className="chip border-high/70 text-high">Fixed rules</span>Written thresholds, no machine learning.</p>
    <ul className="stagger grid items-start gap-3 lg:grid-cols-2">
      {detail.summary.detections.map((d, i) => (
        <li key={i} className={`panel space-y-1 border-l-2 p-4 transition-colors ${d.level === "alert" ? "!border-l-high" : "!border-l-medium"} ${focus === i ? "bg-raised" : ""}`}>
          <h3 className="flex items-start gap-2">
            <ShieldAlert size={17} aria-hidden className={`mt-0.5 shrink-0 ${d.level === "alert" ? "text-high" : "text-medium"}`} />
            {d.title}
          </h3>
          {d.from && <p className="muted text-sm">{when(d.from)}</p>}
          <Collapse title={<span className="text-sm text-cyan">Why this fired</span>}>
            <p className="ident break-all rounded-xl bg-ink p-3">{d.evidence}</p>
            <p className="mt-2 text-sm"><span className="muted">Rule: </span>{d.rule}</p>
            <p className="muted mt-1 text-sm">{d.caveat}</p>
          </Collapse>
          {d.from && d.to && <button className="btn" aria-pressed={focus === i} onClick={() => onFocus(focus === i ? null : i)}>{focus === i ? "Stop highlighting" : "Highlight on the timeline"}</button>}
        </li>
      ))}
    </ul>
    </>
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

function Conversations({ detail, protocol, onClear }: { detail: CaptureDetail; protocol: string; onClear: () => void }) {
  const { conversations, conversation_count: total } = detail.summary;
  const [query, setQuery] = useState("");
  const [by, setBy] = useState<"bytes" | "packets" | null>(null);
  const text = (c: Conversation) => `${c.client} ${c.server} ${c.protocol}/${c.port ?? ""}`.toLowerCase();
  const matching = conversations.filter((c) => (!protocol || c.protocol === protocol) && text(c).includes(query.toLowerCase()));
  const shown = by ? [...matching].sort((a, b) => b[by] - a[by]) : matching;
  const peak = Math.max(1, ...conversations.map((c) => c.bytes));
  const sortable = (key: "bytes" | "packets", title: string) => (
    <th aria-sort={by === key ? "descending" : undefined}><button className="sort" onClick={() => setBy(by === key ? null : key)}>{title}{by === key ? " ↓" : ""}</button></th>
  );
  return (
    <section className="panel overflow-hidden">
      <div className="panel-head">
        <h3>{plural(shown.length, "conversation")}</h3>
        {protocol && <button className="chip border-cyan/60 text-cyan" onClick={onClear}>{protocol} only, clear</button>}
        <Filter label="Filter conversations" value={query} onChange={setQuery} />
      </div>
      <div tabIndex={0} className="overflow-x-auto">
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
      {protocol && matching.length === 0 && <p className="muted p-3 text-sm">No conversation is listed for {protocol}. ARP and similar frames are counted as packets only.</p>}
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
        <div tabIndex={0} className="overflow-x-auto">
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
        <button className="btn btn-icon" aria-label="Copy the SHA-256" title="Copy" onClick={() => navigator.clipboard.writeText(value).then(() => { setCopied(true); toast("SHA-256 copied"); }, () => setCopied(false))}>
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
  const [protocol, setProtocol] = useState("");
  const [baselineChoice, setBaseline] = useState<number | null | undefined>(undefined);
  const [problem, setProblem] = useState("");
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
    setProtocol("");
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
    api.download(`/${space}/captures/${current.id}`, name).then(() => toast(`Saved ${name} to your downloads`), (e: Error) => toast(e.message, "error"));
  };

  const data = detail.data;
  const protocols = Object.entries(data?.summary.protocols ?? {}).map(([name, value], i) => ({ key: name, label: name, value, color: PALETTE[i % PALETTE.length] }));
  const pickProtocol = (name: string) => {
    setProtocol(name);
    if (name) setTab("conversations");
  };
  return (
    <div>
      <PageHeader title="Traffic">
        {data && (
          <section aria-label="Capture summary" className="flex flex-wrap items-center gap-x-7 gap-y-2">
            <Figure label="packets" value={data.summary.packets} hint={`Over ${seconds(data.summary.duration)}`} />
            <Figure label="on the wire" value={size(data.summary.bytes)} />
            <Figure label="conversations" value={data.summary.conversation_count} />
            <Figure label="rule detections" value={data.summary.detections.length} tint={data.summary.detections.length ? "text-high" : ""} />
          </section>
        )}
        {space === "live" && !HOSTED && (
          <label className="btn btn-primary cursor-pointer focus-within:outline-2 focus-within:outline-cyan">
            <Upload size={14} />Import pcap
            <input type="file" className="sr-only" accept=".pcap,.pcapng,.cap" disabled={Boolean(busy)} onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
        )}
      </PageHeader>
      <div className="space-y-3 px-4 pb-6 lg:px-6">
        <section aria-label="Captures">
          <h2 className="sr-only">Captures</h2>
          {busy && <Loading what={`analysis of ${busy}`} />}
          {list.loading && <Loading what="captures" />}
          {problem && <div className="mb-2"><Notice tone="error" title="Import failed">{problem}</Notice></div>}
          <div className="flex flex-wrap items-center gap-2">
          <ul tabIndex={0} className="flex min-w-0 flex-1 max-sm:basis-full gap-2 overflow-x-auto pb-1 pt-0.5 max-sm:flex-col">
            {captures.map((c) => {
              const on = c.id === current?.id;
              return (
                <li key={c.id} className="shrink-0">
                  <button aria-current={on} onClick={() => open(c.id)} className={`relative w-80 max-sm:w-full rounded-xl border px-4 py-1.5 text-left transition-colors ${on ? "border-cyan/60" : "border-line/70 bg-surface hover:border-edge"}`}>
                    {on && <motion.span layoutId="capture-active" aria-hidden className="absolute inset-0 rounded-xl bg-raised" transition={{ duration: 0.35, ease: EASE }} />}
                    <span className="relative block truncate text-sm font-medium" title={c.name}>{c.name}</span>
                    <span className="muted relative block text-xs">{when(c.start)}, {seconds(c.duration)}, {plural(c.detections, "detection")}{c.synthetic && <span className="text-medium">, synthetic</span>}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {data && (
            <div className="flex gap-2">
              <button className="btn" onClick={exportJson}><Download size={14} />JSON</button>
              {space === "live" && !HOSTED && <button className="btn" onClick={() => remove(current)}><Trash2 size={14} />Delete</button>}
            </div>
          )}
          </div>
        </section>
        {list.error && <Notice tone="error" title="Could not load captures">{list.error.message}</Notice>}
        {!current && !list.loading && !list.error && (
          <Empty title="No capture imported" icon={Cable}>
            <p>Import a pcap or pcapng file taken on a network you are authorised to monitor.</p>
          </Empty>
        )}
        {detail.error && <Notice tone="error" title="Could not open the capture">{detail.error.message}</Notice>}
        {current && !data && !detail.error && <Loading what="capture" />}
        {data && (
          <Swap id={data.id} className="space-y-3">
            <h2 className="sr-only">{data.name}</h2>
            {data.summary.truncated && <Notice tone="warning">Only the first {data.summary.packets} packets were analysed.</Notice>}
            <Playback key={data.id} detail={data} windows={anomaly.data?.windows ?? []} focus={focus} />
            <section aria-label="Protocols" className="panel flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3">
              <Donut className="size-28" caption="packets" active={protocol} onPick={pickProtocol} slices={protocols} />
              <ul aria-label="Packets by protocol" className="flex min-w-0 flex-1 flex-wrap gap-1">
                {protocols.map((p) => (
                  <li key={p.key}>
                    <button aria-pressed={protocol === p.key} title="Show these conversations" onClick={() => pickProtocol(protocol === p.key ? "" : p.key)} className={`flex items-center gap-2 rounded-md border px-2.5 py-1 text-sm transition-colors hover:border-cyan/50 ${protocol === p.key ? "border-cyan/70 bg-raised" : "border-line"}`}>
                      <span aria-hidden className="size-2 rounded-full" style={{ background: p.color }} />{p.label}<span className="ident muted">{p.value}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="basis-full">
                <Collapse title={<span className="text-sm">Capture file</span>} meta={`${plural(data.summary.endpoints.length, "address", "addresses")} seen`}>
                  <div className="space-y-2">
                    <Fingerprint key={data.sha256} value={data.sha256} />
                    <p className="muted text-xs">Analysed on this computer. Only headers and counts are kept.</p>
                  </div>
                </Collapse>
              </div>
            </section>
            <Tabs label="Capture analysis" value={tab} onChange={setTab} items={[["detections", "Rule detections", ShieldAlert], ["anomalies", "Unusual activity", Sparkles], ["conversations", "Conversations", ListTree], ["hosts", "Hosts", Users]]} />
            <Swap id={tab}>
              <div role="tabpanel">
                {tab === "detections" && <Detections detail={data} focus={focus} onFocus={setFocus} />}
                {tab === "anomalies" && (
                  <AnomalyView capture={data} others={captures.filter((c) => c.id !== current.id)} baseline={baseline} onBaseline={setBaseline} result={anomaly.data} error={anomaly.error?.message} loading={anomaly.loading} />
                )}
                {tab === "conversations" && <Conversations detail={data} protocol={protocol} onClear={() => setProtocol("")} />}
                {tab === "hosts" && <Hosts detail={data} onDevice={onDevice} />}
              </div>
            </Swap>
          </Swap>
        )}
      </div>
    </div>
  );
}
