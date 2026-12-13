import { FlaskConical, PlugZap, Plus, Radar, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api, useResource } from "./api";
import { ScanDialog, ScopeDialog } from "./components/Dialogs";
import { RunningBadge, Sidebar, type View } from "./components/Shell";
import { Segmented, Tabs } from "./design/layout";
import { Empty, Loading, Notice } from "./design/marks";
import type { ChangeEvent, Scan, ScanDetail, Scope, Space, Status } from "./types";
import { ChangesView } from "./views/ChangesView";
import { ChartView, ScanProgress } from "./views/ChartView";
import { CompareView } from "./views/CompareView";
import { FindingsView } from "./views/FindingsView";
import { LearnView } from "./views/LearnView";
import { LogView } from "./views/LogView";
import { OpenVasView } from "./views/OpenVasView";
import { ReportsView } from "./views/ReportsView";
import { Timeline } from "./views/Timeline";
import { TrafficView } from "./views/TrafficView";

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
        <Empty title="This tab is not connected" icon={PlugZap}>Open the full link that NetSentinel printed in your terminal. It carries the session token.</Empty>
      </main>
    );
  }

  const openDevice = (assetId: number, scan?: number) => {
    if (scan) setScanId(scan);
    setAsset(assetId);
    setView("chart");
  };

  const compare = (before: number, after: number) => {
    setPair([before, after]);
    setView("compare");
  };

  const body = () => {
    if (view === "learn") return <LearnView />;
    if (view === "log") return <LogView key={space} space={space} />;
    if (view === "traffic") return <TrafficView key={space} space={space} onDevice={(a) => openDevice(a)} />;
    const failure = scopes.error ?? scans.error ?? detail.error;
    if (failure) return <div className="p-6"><Notice tone="error" title="Could not load data">{failure.message}</Notice></div>;
    if (scopes.loading) return <Loading what="scopes" />;
    if (!scope) {
      return (
        <Empty title="No authorised scope yet" icon={ShieldCheck}>
          <p>Register the network you have permission to assess. Nothing is sent until you start a scan.</p>
          <div className="mt-4 flex justify-center gap-2">
            <button className="btn btn-primary" onClick={() => setDialog("scope")}>Register scope</button>
            <button className="btn" onClick={() => switchSpace("demo")}>Explore the demo</button>
          </div>
        </Empty>
      );
    }
    if (scans.loading) return <Loading what="scans" />;
    if (view === "changes") return <ChangesView space={space} events={events.data ?? []} scans={scans.data ?? []} onChanged={reloadEvents} onInvestigate={(s, a) => openDevice(a, s)} onCompare={compare} />;
    if (view === "compare") return <CompareView space={space} scans={scans.data ?? []} pair={pair} onPair={setPair} />;
    if (!current) {
      return (
        <Empty title={running ? "First scan in progress" : "No completed scan"} icon={Radar}>
          {running ? "The chart appears when it finishes." : "Start a scan to chart the devices in this scope."}
          {running && <div className="mt-4 text-left text-text"><ScanProgress scan={running} /></div>}
          {!running && <div className="mt-4"><button className="btn btn-primary" onClick={() => setDialog("scan")}>New scan</button></div>}
        </Empty>
      );
    }
    if (!detail.data) return <Loading what={`scan ${current.id}`} />;
    if (view === "findings") {
      return (
        <div className="flex min-h-0 flex-col">
          <div className="w-fit max-w-full px-4 pt-3 lg:px-6">
            <Tabs label="Findings source" value={source} onChange={setSource} items={[["own", "NetSentinel"], ["openvas", "OpenVAS comparison"]]} />
          </div>
          <div key={source} className="enter min-h-0 flex-1">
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
        latest={scans.data?.[0]}
        running={running}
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
    <div className="flex h-full min-h-0 flex-col-reverse sm:flex-row">
      <Sidebar view={view} space={space} alerts={alerts} onView={setView} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-deep px-4 py-1.5 lg:px-6">
          <p className="flex items-center gap-2 font-bold [font-stretch:125%] sm:hidden">
            <img src="/mark.svg" alt="" className="size-7" />NetSentinel
          </p>
          <Segmented label="Workspace" value={space} onChange={switchSpace} items={[["live", "Live"], ["demo", "Demo"]]} />
          {Boolean(scopes.data?.length) && (
            <label className="flex items-center gap-2 text-sm">
              <span className="muted max-sm:sr-only">Scope</span>
              <select className="field ident w-auto max-sm:max-w-[11.5rem]" value={scope?.id ?? ""} onChange={(e) => { setScopeId(Number(e.target.value)); setScanId(null); setAsset(null); setPair(null); }}>
                {scopes.data?.map((s) => <option key={s.id} value={s.id}>{s.cidr} on {s.interface}</option>)}
              </select>
            </label>
          )}
          {space === "live" && scope && <button className="btn max-sm:px-2" title="Add scope" onClick={() => setDialog("scope")}><Plus size={14} aria-hidden /><span className="max-sm:sr-only">Add scope</span></button>}
          <div className="ml-auto flex items-center gap-3">
            {running ? (
              <RunningBadge phase={running.phase} progress={running.progress} onCancel={() => api.post(`/live/scans/${running.id}/cancel`).then(reloadScans, (e: Error) => setProblem(e.message))} />
            ) : (
              space === "live" && scope && <button className="btn btn-primary" disabled={!status.data} onClick={() => setDialog("scan")}><Radar size={15} aria-hidden />New scan</button>
            )}
          </div>
        </header>

        {space === "demo" && (
          <div tabIndex={0} className="flex max-h-28 gap-2 overflow-auto border-b border-medium/60 bg-medium/10 px-4 py-1.5 text-sm lg:px-6">
            <FlaskConical size={16} aria-hidden className="mt-0.5 shrink-0 text-medium" />
            <details className="min-w-0 flex-1">
              <summary>
                <strong className="text-medium">Demonstration data.</strong> Fictional network, no traffic sent.
                <span className="ml-2 text-medium underline underline-offset-4">What this shows</span>
              </summary>
              {view === "traffic" ? <p className="enter">The two captures are synthetic, built to show each detector.</p> : lesson && <p className="enter"><span className="font-semibold">{lesson.title}:</span> {lesson.lesson}</p>}
            </details>
          </div>
        )}
        <div className="space-y-2 px-4 pt-2 empty:hidden lg:px-6">
          {problem && <Notice tone="error">{problem}</Notice>}
          {status.error && <Notice tone="error" title="Disconnected">{status.error.message} <button className="underline" onClick={reloadStatus}>Try again</button></Notice>}
          {space === "live" && last && (last.status === "failed" || last.status === "cancelled") && (
            <Notice tone={last.status === "failed" ? "error" : "warning"} title={`Scan ${last.id} ${last.status}`}>{last.error}</Notice>
          )}
        </div>

        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div key={`${space}-${view}`} className="enter flex min-h-0 flex-1 flex-col [&>*]:min-h-0 [&>*]:flex-1">{body()}</div>
          {scope && completed.length > 0 && (view === "chart" || view === "findings" || view === "reports") && (
            <Timeline scans={scans.data ?? []} selected={current?.id ?? null} onSelect={(id) => { setScanId(id); setFinding(null); }} onCompare={compare} />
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
