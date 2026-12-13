import { Download, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { api, useResource } from "../api";
import { Empty, Loading, Notice } from "../design/marks";
import { plural, seconds, when } from "../format";
import { EvaluationPanel } from "./EvaluationPanel";
import type { ActivityWindow, AnomalyResult, CaptureBrief, CaptureDetail, Space } from "../types";

const MAX_BYTES = 50 * 1024 * 1024;
const TABS = { detections: "Detections", anomalies: "Unusual activity", conversations: "Conversations", hosts: "Hosts" } as const;
type Tab = keyof typeof TABS;

const DETECTOR: Record<string, string> = { robust_distance: "distance from baseline", fixed_rules: "fixed limits" };

export function size(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const clock = (value: number) => new Date(value * 1000).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });

export function Strip({ detail, windows }: { detail: CaptureDetail; windows: ActivityWindow[] }) {
  const { start, bin_seconds: width, packets } = detail.summary.timeline;
  const span = packets.length * width;
  const peak = Math.log1p(Math.max(...packets));
  const at = (time: number) => Math.min(100, Math.max(0, ((time - start) / span) * 100));
  return (
    <figure className="border-b border-contour px-3 pb-1 pt-3">
      <svg viewBox="0 0 1000 68" preserveAspectRatio="none" className="h-20 w-full" role="img" aria-label={`Packets over time, peak ${Math.max(...packets)} per ${width.toFixed(1)} seconds`}>
        {packets.map((count, i) => {
          const height = count ? Math.max(2, (Math.log1p(count) / peak) * 56) : 0;
          return <rect key={i} x={(i * 1000) / packets.length} y={58 - height} width={Math.max(1, 1000 / packets.length - 0.6)} height={height} className="fill-teal-deep" />;
        })}
        <line x1="0" x2="1000" y1="58.5" y2="58.5" className="stroke-contour" />
        {windows.filter((w) => w.flagged || w.also.length > 0).map((w, i) => (
          <line key={i} x1={at(w.start) * 10} x2={Math.max(at(w.start) * 10 + 3, at(w.start + 5) * 10)} y1="64" y2="64" strokeWidth="6" strokeDasharray={w.flagged ? undefined : "2 2"} className="stroke-high">
            <title>{`${w.source} at ${clock(w.start)}`}</title>
          </line>
        ))}
      </svg>
      <figcaption className="muted flex flex-wrap justify-between gap-x-4 text-xs">
        <span className="ident">{clock(start)}</span>
        <span>Packets per {width < 10 ? width.toFixed(1) : Math.round(width)} s, logarithmic height{windows.length > 0 && ". Marks below: solid flagged by the model, dashed by a simpler detector only"}</span>
        <span className="ident">{clock(start + span)}</span>
      </figcaption>
    </figure>
  );
}

function Detections({ detail }: { detail: CaptureDetail }) {
  if (detail.summary.detections.length === 0) {
    return <p className="muted p-3">None of the traffic rules matched. That does not show the traffic was harmless.</p>;
  }
  return (
    <ul className="max-w-3xl divide-y divide-contour/60 px-3">
      {detail.summary.detections.map((d, i) => (
        <li key={i} className="space-y-1 py-3">
          <h3 className="flex items-start gap-2">
            <span aria-hidden className={`mt-1.5 size-2.5 shrink-0 ${d.level === "alert" ? "bg-high" : "border-2 border-medium"}`} />
            {d.title}
          </h3>
          {d.from && <p className="muted text-sm">{when(d.from)}</p>}
          <p className="ident break-all">{d.evidence}</p>
          <p className="muted text-sm">Rule: {d.rule}</p>
          <p className="muted text-sm">{d.caveat}</p>
        </li>
      ))}
    </ul>
  );
}

function Anomalies({ capture, others, baseline, onBaseline, result, error, loading }: {
  capture: CaptureDetail; others: CaptureBrief[]; baseline: number | null; onBaseline: (id: number | null) => void;
  result?: AnomalyResult; error?: string; loading: boolean;
}) {
  const flagged = (result?.windows ?? []).filter((w) => w.flagged || w.also.length > 0).sort((a, b) => Number(b.flagged) - Number(a.flagged) || b.score - a.score);
  return (
    <div className="space-y-3 p-3">
      <label className="flex flex-wrap items-center gap-2 text-sm">
        <span>Compare {capture.name} with normal traffic from</span>
        <select className="field w-auto" value={baseline ?? ""} onChange={(e) => onBaseline(e.target.value ? Number(e.target.value) : null)}>
          <option value="">choose a baseline</option>
          {others.map((c) => <option key={c.id} value={c.id}>{c.name}, {plural(c.windows, "window")}</option>)}
        </select>
      </label>
      <p className="muted max-w-3xl text-sm">
        An Isolation Forest learns how each host behaves in five-second windows of the baseline, then marks windows that are easier to isolate than 99% of them.
        Unusual is not the same as malicious, and it can only be as normal as the baseline you choose.
      </p>
      {others.length === 0 && <Notice tone="info">Import a second capture of ordinary activity to use as the baseline.</Notice>}
      {error && <Notice tone="error" title="Could not compare">{error}</Notice>}
      {loading && <Loading what="comparison" />}
      {result && result.baseline_detections > 0 && (
        <Notice tone="warning">The baseline itself matches {plural(result.baseline_detections, "traffic rule")}. Activity like that will look normal.</Notice>
      )}
      {result && (
        <>
          <p role="status">{plural(result.windows.filter((w) => w.flagged).length, "window")} of {result.windows.length} flagged by the model, {flagged.length - result.windows.filter((w) => w.flagged).length} more by a simpler detector only.</p>
          {flagged.length > 0 && (
            <div tabIndex={0} className="overflow-x-auto">
              <table className="data-table">
                <thead><tr><th>Time</th><th>Source</th><th>Flagged by</th><th>Differs from the baseline in</th></tr></thead>
                <tbody>
                  {flagged.slice(0, 100).map((w) => (
                    <tr key={`${w.source}-${w.start}`}>
                      <td className="ident whitespace-nowrap">{clock(w.start)}</td>
                      <td className="ident">{w.source}</td>
                      <td>
                        {w.flagged && <span className="block whitespace-nowrap border-b-2 border-high">model, score {w.score.toFixed(2)}</span>}
                        {w.also.map((a) => <span key={a} className="muted block whitespace-nowrap">{DETECTOR[a]}</span>)}
                      </td>
                      <td>{w.differences.length === 0 ? <span className="muted">no single measure stands out</span> : w.differences.map((d) => (
                        <span key={d.feature} className="block">{d.feature} <span className="ident">{d.value}</span>, usually <span className="ident">{d.usual}</span></span>
                      ))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      <EvaluationPanel />
    </div>
  );
}

function Conversations({ detail }: { detail: CaptureDetail }) {
  const { conversations, conversation_count: total } = detail.summary;
  return (
    <div tabIndex={0} className="overflow-x-auto">
      <table className="data-table">
        <thead><tr><th>Client</th><th>Server</th><th>Service</th><th>Packets</th><th>Bytes</th><th>Connections</th></tr></thead>
        <tbody>
          {conversations.map((c, i) => (
            <tr key={i}>
              <td className="ident">{c.client}</td>
              <td className="ident">{c.server}</td>
              <td className="ident whitespace-nowrap">{c.protocol}{c.port !== null ? `/${c.port}` : ""}</td>
              <td className="ident">{c.packets}</td>
              <td className="ident whitespace-nowrap">{size(c.bytes)}</td>
              <td className="text-sm whitespace-nowrap">{c.protocol === "TCP" && c.syn > 0 ? `${c.accepted} accepted, ${c.refused} refused of ${c.syn}` : <span className="muted">not seen starting</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {total > conversations.length && <p className="muted p-3 text-sm">Showing the {conversations.length} largest of {total}.</p>}
    </div>
  );
}

function Hosts({ detail, onDevice }: { detail: CaptureDetail; onDevice: (assetId: number) => void }) {
  return (
    <div className="space-y-4">
      <div tabIndex={0} className="overflow-x-auto">
        <table className="data-table">
          <thead><tr><th>Address</th><th>MAC</th><th>Sent</th><th>Received</th><th>In inventory</th></tr></thead>
          <tbody>
            {detail.summary.endpoints.map((e) => (
              <tr key={e.ip}>
                <td className="ident">{e.ip}</td>
                <td className="ident">{e.mac ?? ""}</td>
                <td className="ident whitespace-nowrap">{e.sent}, {size(e.bytes_sent)}</td>
                <td className="ident">{e.received}</td>
                <td>
                  {e.inventory ? (
                    <>
                      <button className="underline underline-offset-4" onClick={() => onDevice(e.inventory!.asset_id)}>{e.inventory.label ?? "Open device"}</button>
                      {e.mac && e.inventory.mac && e.mac !== e.inventory.mac && <span className="block text-xs text-medium">different MAC than scanned</span>}
                    </>
                  ) : <span className="muted">not scanned</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {detail.summary.dns_names.length > 0 && (
        <section className="px-3 pb-3">
          <h2>Names asked for</h2>
          <ul className="mt-1">
            {detail.summary.dns_names.map((n) => <li key={n.name} className="ident break-all">{n.name} <span className="muted">{n.count}</span></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}

export function TrafficView({ space, onDevice }: { space: Space; onDevice: (assetId: number) => void }) {
  const list = useResource<CaptureBrief[]>(`/${space}/captures`);
  const [chosen, setChosen] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>("detections");
  const [baselineChoice, setBaseline] = useState<number | null | undefined>(undefined);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState("");
  const captures = list.data ?? [];
  const current = captures.find((c) => c.id === chosen) ?? captures[0];
  const detail = useResource<CaptureDetail>(current ? `/${space}/captures/${current.id}` : null);
  const demoBaseline = space === "demo" ? captures.find((c) => c.name.includes("baseline") && c.id !== current?.id)?.id : undefined;
  const baseline = baselineChoice === undefined ? (demoBaseline ?? null) : baselineChoice === current?.id ? null : baselineChoice;
  const anomaly = useResource<AnomalyResult>(current && baseline ? `/${space}/captures/${current.id}/anomalies?baseline=${baseline}` : null);

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    setProblem("");
    if (file.size > MAX_BYTES) return setProblem(`${file.name} is ${size(file.size)}. The import limit is 50 MB. Capture for a shorter time or with a smaller snap length.`);
    setBusy(file.name);
    try {
      const name = file.name.replace(/[^\w .()-]/g, "_").slice(-120);
      const created = await api.upload<CaptureBrief>(`/${space}/captures?name=${encodeURIComponent(name)}`, file);
      setChosen(created.id);
      list.reload();
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setBusy("");
    }
  };

  const remove = async (capture: CaptureBrief) => {
    if (!window.confirm(`Delete the analysis of ${capture.name}?`)) return;
    await api.remove(`/${space}/captures/${capture.id}`).then(() => { setChosen(null); list.reload(); }, (e: Error) => setProblem(e.message));
  };

  const exportJson = () => api.download(`/${space}/captures/${current.id}`, `netsentinel-traffic-${current.id}.json`).catch((e: Error) => setProblem(e.message));

  return (
    <div tabIndex={0} className="flex h-full min-h-0 flex-col max-lg:overflow-auto lg:flex-row">
      <section aria-label="Captures" className="flex max-h-48 shrink-0 flex-col border-b border-contour lg:max-h-none lg:w-72 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between gap-2 border-b border-contour px-3 py-2">
          <h1>Captures</h1>
          {space === "live" && (
            <label className="btn cursor-pointer focus-within:outline-2 focus-within:outline-teal">
              <Upload size={14} />Import pcap
              <input type="file" className="sr-only" accept=".pcap,.pcapng,.cap" disabled={Boolean(busy)} onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
          )}
        </div>
        {busy && <Loading what={`analysis of ${busy}`} />}
        {list.loading && <Loading what="captures" />}
        {problem && <Notice tone="error" title="Import failed">{problem}</Notice>}
        <ul className="min-h-0 flex-1 overflow-auto">
          {captures.map((c) => (
            <li key={c.id}>
              <button aria-current={c.id === current?.id} onClick={() => setChosen(c.id)} className={`w-full border-b border-contour/60 px-3 py-2 text-left hover:bg-raised ${c.id === current?.id ? "bg-raised shadow-[inset_3px_0_0_var(--color-teal)]" : ""}`}>
                <span className="block break-words font-medium">{c.name}</span>
                <span className="muted block text-xs">{plural(c.packets, "packet")} over {seconds(c.duration)}. {plural(c.detections, "detection")}.</span>
                {c.synthetic && <span className="mt-1 inline-block border border-dashed border-medium px-1 text-xs text-medium">synthetic</span>}
              </button>
            </li>
          ))}
        </ul>
      </section>
      <div className="flex min-w-0 flex-col max-lg:shrink-0 lg:min-h-0 lg:flex-1">
        {list.error && <Notice tone="error" title="Could not load captures">{list.error.message}</Notice>}
        {!current && !list.loading && !list.error && (
          <Empty title="No capture imported">
            <p>Import a pcap or pcapng file taken on a network you are authorised to monitor. It is analysed here and only headers and counts are kept.</p>
          </Empty>
        )}
        {detail.error && <Notice tone="error" title="Could not open the capture">{detail.error.message}</Notice>}
        {current && !detail.data && !detail.error && <Loading what="capture" />}
        {detail.data && (
          <>
            <header className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-contour px-3 py-2 text-sm">
              <h2 className="break-all">{detail.data.name}</h2>
              <span className="muted">{size(detail.data.summary.bytes)} on the wire, {when(detail.data.start)}</span>
              <span className="muted">{Object.entries(detail.data.summary.protocols).map(([k, v]) => `${k} ${v}`).join(", ")}</span>
              <div className="ml-auto flex gap-2">
                <button className="btn" onClick={exportJson}><Download size={14} />JSON</button>
                {space === "live" && <button className="btn" onClick={() => remove(current)}><Trash2 size={14} />Delete</button>}
              </div>
              <p className="ident muted w-full break-all text-xs">SHA-256 {detail.data.sha256}</p>
            </header>
            {detail.data.summary.truncated && <Notice tone="warning">Only the first {detail.data.summary.packets} packets were analysed.</Notice>}
            <Strip detail={detail.data} windows={anomaly.data?.windows ?? []} />
            <div role="tablist" aria-label="Capture analysis" tabIndex={0} className="flex overflow-x-auto border-b border-contour">
              {(Object.keys(TABS) as Tab[]).map((key) => (
                <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={`whitespace-nowrap border-b-2 px-4 py-2 text-sm ${tab === key ? "border-teal text-chalk" : "border-transparent text-pencil hover:text-chalk"}`}>
                  {TABS[key]}
                </button>
              ))}
            </div>
            <div role="tabpanel" tabIndex={0} className="lg:min-h-0 lg:flex-1 lg:overflow-auto">
              {tab === "detections" && <Detections detail={detail.data} />}
              {tab === "anomalies" && (
                <Anomalies capture={detail.data} others={captures.filter((c) => c.id !== current.id)} baseline={baseline} onBaseline={setBaseline} result={anomaly.data} error={anomaly.error?.message} loading={anomaly.loading} />
              )}
              {tab === "conversations" && <Conversations detail={detail.data} />}
              {tab === "hosts" && <Hosts detail={detail.data} onDevice={onDevice} />}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
