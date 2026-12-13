import { Archive, FlaskConical, PlugZap, Plus, Radar, ShieldCheck } from "lucide-react";
import { MotionConfig } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, useResource } from "./api";
import { HOSTED, REPOSITORY } from "./hosted";
import { ScanDialog, ScopeDialog } from "./components/Dialogs";
import { RunningBadge, Sidebar, type View } from "./components/Shell";
import { Segmented, Tabs } from "./design/layout";
import { Popover, Swap, Toaster } from "./design/motion";
import { Select } from "./design/select";
import { Logo } from "./components/Logo";
import { Empty, Loading, Notice } from "./design/marks";
import type { ChangeEvent, Scan, ScanDetail, Scope, Space, Status } from "./types";
import { ChangesView } from "./views/ChangesView";
import { ChartView, ScanProgress } from "./views/ChartView";
import { CompareView } from "./views/CompareView";
import { FindingsView } from "./views/FindingsView";
import { LogView } from "./views/LogView";
import { OpenVasView } from "./views/OpenVasView";
import { ReportsView } from "./views/ReportsView";
import { ScanHistory } from "./views/ScanHistory";
import { TrafficView } from "./views/TrafficView";

export function App({ hasToken }: { hasToken: boolean }) {
  const [space, setSpace] = useState<Space>(HOSTED ? "demo" : "live");
  const [view, setView] = useState<View>("chart");
  const [scopeId, setScopeId] = useState<number | null>(null);
  const [scanId, setScanId] = useState<number | null>(null);
  const [asset, setAsset] = useState<number | null>(null);
  const [finding, setFinding] = useState<number | null>(null);
  const [pair, setPair] = useState<[number, number] | null>(null);
  const [dialog, setDialog] = useState<"scan" | "scope" | null>(null);
  const [problem, setProblem] = useState("");
  const [source, setSource] = useState<"own" | "openvas">("own");
  const scroller = useRef<HTMLElement>(null);

  const status = useResource<Status>(hasToken ? "/status" : null);
  const scopes = useResource<Scope[]>(hasToken ? `/${space}/scopes` : null);
  const scope = scopes.data?.find((s) => s.id === scopeId) ?? scopes.data?.[0];
  const scans = useResource<Scan[]>(scope ? `/${space}/scans?scope_id=${scope.id}` : null);
  const events = useResource<ChangeEvent[]>(scope ? `/${space}/events?scope_id=${scope.id}` : null);
  const completed = scans.data?.filter((s) => s.status === "completed") ?? [];
  const current = completed.find((s) => s.id === scanId) ?? (HOSTED ? completed.find((s) => s.host_count > 0) : undefined) ?? completed[0];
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

  useEffect(() => {
    scroller.current?.scrollTo?.(0, 0);
  }, [view, space, source]);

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
      const sources = <Tabs label="Findings source" value={source} onChange={setSource} items={[["own", "NetSentinel"], ["openvas", "OpenVAS comparison"]]} />;
      return (
        <Swap id={source}>
          {source === "own"
            ? <FindingsView detail={detail.data} selected={finding} onSelect={setFinding} onDevice={(a) => openDevice(a)} sources={sources} />
            : <OpenVasView key={`${space}-${detail.data.scope.id}`} space={space} detail={detail.data} sources={sources} />}
        </Swap>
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
        onScan={setScanId}
        onFinding={(id) => {
          setFinding(id);
          setView("findings");
        }}
      />
    );
  };

  const alerts = events.data?.filter((e) => e.level === "alert" && !e.acknowledged).length ?? 0;
  const lesson = space === "demo" ? detail.data?.sensor.scenario : undefined;

  const demo = space === "demo";
  const control = space === "live" && !HOSTED;
  const showsScan = view === "chart" || view === "findings" || view === "reports";

  return (
    <MotionConfig reducedMotion="user">
    <div className="flex h-full min-h-0 flex-col-reverse sm:flex-row">
      <Sidebar view={view} alerts={alerts} onView={setView} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className={`relative z-30 flex min-h-14 flex-wrap items-center gap-2 border-b bg-deep px-4 py-2 lg:px-6 ${demo ? "border-medium/60" : "border-line"}`}>
          <p className="flex items-center gap-2 font-semibold sm:hidden">
            <Logo className="size-7" /><span className="max-[420px]:sr-only">NetSentinel</span>
          </p>
          <Segmented label="Workspace" value={space} onChange={switchSpace} items={[["live", HOSTED ? "Recorded lab" : "Live"], ["demo", "Demo"]]} />
          {demo && (
            <Popover
              align="left"
              label="Demo data, what this shows"
              buttonClass="flex items-center gap-1.5 rounded-md border border-medium/60 bg-medium/10 px-3 py-1.5 text-xs font-medium text-medium transition-colors hover:bg-medium/20"
              button={<><FlaskConical size={13} aria-hidden />Demo data</>}
            >
              {() => (
                <div className="space-y-2 p-1 text-sm">
                  <p><strong className="text-medium">Demonstration data.</strong> Fictional network, no traffic sent.</p>
                  {HOSTED && <p className="muted">Nothing is scanned from this website. <a className="underline" href={REPOSITORY}>Source and local setup</a></p>}
                  {view === "traffic" ? <p className="muted">The two captures are synthetic, built to show each detector.</p> : lesson && <p className="muted"><span className="font-medium text-text">{lesson.title}:</span> {lesson.lesson}</p>}
                </div>
              )}
            </Popover>
          )}
          {HOSTED && !demo && (
            <Popover
              align="left"
              label="Recorded results, what this shows"
              buttonClass="flex items-center gap-1.5 rounded-md border border-cyan/50 bg-cyan/10 px-3 py-1.5 text-xs font-medium text-cyan transition-colors hover:bg-cyan/20"
              button={<><Archive size={13} aria-hidden />Recorded<span className="max-sm:sr-only"> results</span></>}
            >
              {() => (
                <div className="space-y-2 p-1 text-sm">
                  <p><strong className="text-cyan">Recorded results.</strong> Scans of an isolated lab virtual machine, made with the local version.</p>
                  <p className="muted">Nothing is scanned from this website. <a className="underline" href={REPOSITORY}>Source and local setup</a></p>
                </div>
              )}
            </Popover>
          )}
          {Boolean(scopes.data?.length) && (
            <div className="flex min-w-0 items-center max-sm:min-w-[9.5rem] max-sm:flex-1">
              <Select label="Scope" className="ident !w-auto max-sm:!w-full max-sm:!px-2 max-sm:!text-xs" value={String(scope?.id ?? "")} onChange={(v) => { setScopeId(Number(v)); setScanId(null); setAsset(null); setPair(null); }} options={(scopes.data ?? []).map((s) => ({ value: String(s.id), label: `${s.cidr} on ${s.interface}` }))} />
            </div>
          )}
          {control && scope && <button className="btn btn-icon max-sm:order-1" aria-label="Add scope" title="Add scope" onClick={() => setDialog("scope")}><Plus size={15} aria-hidden /></button>}
          <div className="ml-auto flex items-center gap-2 max-sm:order-2">
            {showsScan && current && <ScanHistory scans={scans.data ?? []} selected={current.id} onSelect={(id) => { setScanId(id); setFinding(null); }} onCompare={compare} />}
            {running ? (
              <RunningBadge phase={running.phase} progress={running.progress} onCancel={() => api.post(`/live/scans/${running.id}/cancel`).then(reloadScans, (e: Error) => setProblem(e.message))} />
            ) : (
              control && scope && <button className="btn btn-primary" disabled={!status.data} onClick={() => setDialog("scan")}><Radar size={15} aria-hidden />New scan</button>
            )}
          </div>
        </header>

        <main ref={scroller} tabIndex={-1} className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden outline-none">
          <div className="space-y-2 px-4 pt-3 empty:hidden lg:px-6">
            {problem && <Notice tone="error">{problem}</Notice>}
            {status.error && <Notice tone="error" title="Disconnected">{status.error.message} <button className="underline" onClick={reloadStatus}>Try again</button></Notice>}
            {space === "live" && last && (last.status === "failed" || last.status === "cancelled") && (
              <Notice tone={last.status === "failed" ? "error" : "warning"} title={`Scan ${last.id} ${last.status}`}>{last.error}</Notice>
            )}
          </div>
          <Swap id={`${space}-${view}`} className="flex min-h-full flex-col [&>*]:flex-1">{body()}</Swap>
        </main>
      </div>

      <Toaster />
      {dialog === "scope" && status.data && (
        <ScopeDialog status={status.data} onClose={() => setDialog(null)} onCreated={(created) => { setDialog(null); setSpace("live"); setScopeId(created.id); scopes.reload(); }} />
      )}
      {dialog === "scan" && status.data && scope && space === "live" && (
        <ScanDialog status={status.data} scope={scope} onClose={() => setDialog(null)} onStarted={() => { setDialog(null); setScanId(null); reloadScans(); }} />
      )}
    </div>
    </MotionConfig>
  );
}
