import { Activity, AudioWaveform, BookOpen, FileText, GitCompare, History, Radar, ScrollText, ShieldAlert } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api, useResource } from "./api";
import { ScanDialog, ScopeDialog } from "./components/Dialogs";
import { Empty, Loading, Notice } from "./design/marks";
import type { ChangeEvent, Scan, ScanDetail, Scope, Space, Status } from "./types";
import { ChangesView } from "./views/ChangesView";
import { ChartView } from "./views/ChartView";
import { CompareView } from "./views/CompareView";
import { FindingsView } from "./views/FindingsView";
import { LearnView } from "./views/LearnView";
import { LogView } from "./views/LogView";
import { OpenVasView } from "./views/OpenVasView";
import { ReportsView } from "./views/ReportsView";
import { Timeline } from "./views/Timeline";
import { TrafficView } from "./views/TrafficView";

const VIEWS = [
  { key: "chart", label: "Chart", icon: Radar },
  { key: "findings", label: "Findings", icon: ShieldAlert },
  { key: "changes", label: "Changes", icon: History },
  { key: "compare", label: "Compare", icon: GitCompare },
  { key: "traffic", label: "Traffic", icon: AudioWaveform },
  { key: "reports", label: "Report", icon: FileText },
  { key: "log", label: "Log", icon: ScrollText },
  { key: "learn", label: "Learn", icon: BookOpen },
] as const;
type View = (typeof VIEWS)[number]["key"];

export function App({ hasToken }: { hasToken: boolean }) {
  const [space, setSpace] = useState<Space>("live");
  const [view, setView] = useState<View>("chart");
  const [scopeId, setScopeId] = useState<number | null>(null);
  const [scanId, setScanId] = useState<number | null>(null);
  const [asset, setAsset] = useState<number | null>(null);
  const [finding, setFinding] = useState<number | null>(null);
  const [pair, setPair] = useState<[number, number] | null>(null);
  const [dialog, setDialog] = useState<"scan" | "scope" | null>(null);
  const [problem, setProblem] = useState("");
  const [source, setSource] = useState<"own" | "openvas">("own");

  const status = useResource<Status>(hasToken ? "/status" : null);
  const scopes = useResource<Scope[]>(hasToken ? `/${space}/scopes` : null);
  const scope = scopes.data?.find((s) => s.id === scopeId) ?? scopes.data?.[0];
  const scans = useResource<Scan[]>(scope ? `/${space}/scans?scope_id=${scope.id}` : null);
  const events = useResource<ChangeEvent[]>(scope ? `/${space}/events?scope_id=${scope.id}` : null);
  const completed = scans.data?.filter((s) => s.status === "completed") ?? [];
  const current = completed.find((s) => s.id === scanId) ?? completed[0];
  const detail = useResource<ScanDetail>(current ? `/${space}/scans/${current.id}` : null);
  const running = space === "live" ? scans.data?.find((s) => s.status === "running" || s.status === "queued") : undefined;
  const last = scans.data?.[0];

  const reloadScans = scans.reload;
  const reloadEvents = events.reload;
  const reloadDetail = detail.reload;
  const reloadStatus = status.reload;

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(reloadScans, 1000);
    return () => {
      window.clearInterval(timer);
      reloadEvents();
      reloadStatus();
    };
  }, [running?.id, reloadScans, reloadEvents, reloadStatus]);

  const switchSpace = (next: Space) => {
    setSpace(next);
    setScopeId(null);
    setScanId(null);
    setAsset(null);
    setFinding(null);
    setPair(null);
  };
  const changed = useCallback(() => {
    reloadDetail();
    reloadEvents();
  }, [reloadDetail, reloadEvents]);

  if (!hasToken || status.error?.status === 401) {
    return (
      <main className="flex h-full">
        <Empty title="This tab is not connected">Open the full link that NetSentinel printed in your terminal. It carries the session token.</Empty>
      </main>
    );
  }

  const openDevice = (assetId: number, scan?: number) => {
    if (scan) setScanId(scan);
    setAsset(assetId);
    setView("chart");
  };

  const body = () => {
    if (view === "learn") return <LearnView />;
    if (view === "log") return <LogView key={space} space={space} />;
    if (view === "traffic") return <TrafficView key={space} space={space} onDevice={(a) => openDevice(a)} />;
    const failure = scopes.error ?? scans.error ?? detail.error;
    if (failure) return <div className="p-4"><Notice tone="error" title="Could not load data">{failure.message}</Notice></div>;
    if (scopes.loading) return <Loading what="scopes" />;
    if (!scope) {
      return (
        <Empty title="No authorised scope yet">
          <p>Register the network you have permission to assess. Nothing is sent until you start a scan.</p>
          <div className="mt-4 flex justify-center gap-2">
            <button className="btn btn-primary" onClick={() => setDialog("scope")}>Register scope</button>
            <button className="btn" onClick={() => switchSpace("demo")}>Explore the demo</button>
          </div>
        </Empty>
      );
    }
    if (scans.loading) return <Loading what="scans" />;
    if (view === "changes") return <ChangesView space={space} events={events.data ?? []} scans={scans.data ?? []} onChanged={reloadEvents} onInvestigate={(s, a) => openDevice(a, s)} />;
    if (view === "compare") return <CompareView space={space} scans={scans.data ?? []} pair={pair} onPair={setPair} />;
    if (!current) {
      return (
        <Empty title={running ? "First scan in progress" : "No completed scan"}>
          {running ? "The chart appears when it finishes." : "Start a scan to chart the devices in this scope."}
          {!running && <div className="mt-4"><button className="btn btn-primary" onClick={() => setDialog("scan")}>New scan</button></div>}
        </Empty>
      );
    }
    if (!detail.data) return <Loading what={`scan ${current.id}`} />;
    if (view === "findings") {
      return (
        <div className="flex min-h-0 flex-col">
          <div role="tablist" aria-label="Findings source" className="flex border-b border-contour">
            {([["own", "NetSentinel"], ["openvas", "OpenVAS comparison"]] as const).map(([key, label]) => (
              <button key={key} role="tab" aria-selected={source === key} onClick={() => setSource(key)} className={`border-b-2 px-4 py-2 text-sm ${source === key ? "border-teal text-chalk" : "border-transparent text-pencil hover:text-chalk"}`}>
                {label}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1">
            {source === "own"
              ? <FindingsView detail={detail.data} selected={finding} onSelect={setFinding} onDevice={(a) => openDevice(a)} />
              : <OpenVasView key={`${space}-${detail.data.scope.id}`} space={space} detail={detail.data} />}
          </div>
        </div>
      );
    }
    if (view === "reports") return <ReportsView space={space} scans={scans.data ?? []} detail={detail.data} />;
    return (
      <ChartView
        space={space}
        detail={detail.data}
        changes={events.data ?? []}
        selected={asset}
        onSelect={setAsset}
        onChanged={changed}
        onFinding={(id) => {
          setFinding(id);
          setView("findings");
        }}
      />
    );
  };

  const alerts = events.data?.filter((e) => e.level === "alert" && !e.acknowledged).length ?? 0;
  const lesson = space === "demo" ? detail.data?.sensor.scenario : undefined;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-contour bg-slate px-3 py-2">
        <p className="flex items-center gap-2 font-semibold [font-stretch:125%]">
          <img src="/mark.svg" alt="" className="size-6" />NetSentinel
        </p>
        <div role="group" aria-label="Workspace" className="flex">
          {(["live", "demo"] as Space[]).map((s) => (
            <button key={s} aria-pressed={space === s} onClick={() => switchSpace(s)} className={`btn -ml-px first:ml-0 ${space === s ? (s === "demo" ? "relative border-medium bg-medium text-graphite hover:bg-medium" : "relative border-teal text-teal") : ""}`}>
              {s === "live" ? "Live" : "Demo"}
            </button>
          ))}
        </div>
        {Boolean(scopes.data?.length) && (
          <label className="flex items-center gap-2 text-sm">
            <span className="muted">Scope</span>
            <select className="field ident w-auto" value={scope?.id ?? ""} onChange={(e) => { setScopeId(Number(e.target.value)); setScanId(null); setAsset(null); setPair(null); }}>
              {scopes.data?.map((s) => <option key={s.id} value={s.id}>{s.cidr} on {s.interface}</option>)}
            </select>
          </label>
        )}
        {space === "live" && scope && <button className="btn" onClick={() => setDialog("scope")}>Add scope</button>}
        <div className="ml-auto flex items-center gap-3">
          {running ? (
            <div role="status" className="flex items-center gap-3 text-sm">
              <Activity size={15} aria-hidden className="text-teal" />
              <span>{running.phase}</span>
              <progress aria-label="Scan progress" max={1} value={running.progress} className="h-1.5 w-40 accent-teal" />
              <span className="ident w-10">{Math.round(running.progress * 100)}%</span>
              <button className="btn" onClick={() => api.post(`/live/scans/${running.id}/cancel`).then(reloadScans, (e: Error) => setProblem(e.message))}>Cancel scan</button>
            </div>
          ) : (
            space === "live" && scope && <button className="btn btn-primary" disabled={!status.data} onClick={() => setDialog("scan")}>New scan</button>
          )}
        </div>
      </header>

      {space === "demo" && (
        <div tabIndex={0} className="border-b border-medium bg-medium/10 px-3 py-1.5 text-sm max-sm:max-h-16 max-sm:overflow-auto">
          <strong className="text-medium">Demonstration data.</strong> Fictional network, no traffic sent.{" "}
          {view === "traffic" ? <span>The two captures are synthetic, built to show each detector.</span> : lesson && <span><span className="font-semibold">{lesson.title}:</span> {lesson.lesson}</span>}
        </div>
      )}
      {problem && <Notice tone="error">{problem}</Notice>}
      {status.error && <Notice tone="error" title="Disconnected">{status.error.message} <button className="underline" onClick={reloadStatus}>Try again</button></Notice>}
      {space === "live" && last && (last.status === "failed" || last.status === "cancelled") && (
        <Notice tone={last.status === "failed" ? "error" : "warning"} title={`Scan ${last.id} ${last.status}`}>{last.error}</Notice>
      )}

      <div className="flex min-h-0 flex-1 flex-col-reverse sm:flex-row">
        <nav aria-label="Views" className="flex shrink-0 overflow-x-auto border-t border-contour bg-slate sm:w-20 sm:flex-col sm:border-r sm:border-t-0">
          {VIEWS.map(({ key, label, icon: Icon }) => (
            <button key={key} onClick={() => setView(key)} aria-current={view === key ? "page" : undefined} className={`relative flex min-w-0 flex-1 flex-col items-center gap-1 px-0.5 py-3 text-xs sm:flex-none ${view === key ? "bg-graphite text-teal" : "text-pencil hover:text-chalk"}`}>
              <Icon size={19} aria-hidden />
              {label}
              {key === "changes" && alerts > 0 && <span className="ident absolute right-2 top-1.5 bg-high px-1 text-graphite" aria-label={`${alerts} unreviewed alerts`}>{alerts}</span>}
            </button>
          ))}
        </nav>
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex min-h-0 flex-1 flex-col [&>*]:min-h-0 [&>*]:flex-1">{body()}</div>
          {scope && completed.length > 0 && (view === "chart" || view === "findings" || view === "reports") && (
            <Timeline scans={scans.data ?? []} selected={current?.id ?? null} onSelect={(id) => { setScanId(id); setFinding(null); }} onCompare={(a, b) => { setPair([a, b]); setView("compare"); }} />
          )}
        </main>
      </div>

      {dialog === "scope" && status.data && (
        <ScopeDialog status={status.data} onClose={() => setDialog(null)} onCreated={(created) => { setDialog(null); setSpace("live"); setScopeId(created.id); scopes.reload(); }} />
      )}
      {dialog === "scan" && status.data && scope && space === "live" && (
        <ScanDialog status={status.data} scope={scope} onClose={() => setDialog(null)} onStarted={() => { setDialog(null); setScanId(null); reloadScans(); }} />
      )}
    </div>
  );
}
