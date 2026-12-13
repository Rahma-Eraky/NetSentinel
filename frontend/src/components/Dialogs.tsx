import { Check, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { api, useResource } from "../api";
import { Notice } from "../design/marks";
import type { Preflight, Scope, Status } from "../types";

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);
  return (
    <dialog ref={dialog} onClose={onClose} aria-label={title} className="w-[36rem] max-w-[calc(100vw-2rem)]">
      <header className="flex items-center justify-between border-b border-line px-5 py-3">
        <h2>{title}</h2>
        <button className="btn btn-icon" onClick={onClose} aria-label="Close"><X size={16} /></button>
      </header>
      <div className="p-5">{children}</div>
    </dialog>
  );
}

export function ScopeDialog({ status, onClose, onCreated }: { status: Status; onClose: () => void; onCreated: (scope: Scope) => void }) {
  const [error, setError] = useState("");
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    api.post<Scope>("/live/scopes", Object.fromEntries(new FormData(event.currentTarget))).then(onCreated, (e: Error) => setError(e.message));
  };
  return (
    <Modal title="Register an authorised scope" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3 text-sm">
        <label className="block">Name<input name="name" className="field mt-1" required maxLength={80} placeholder="DeltaNet host-only lab" /></label>
        <label className="block">Network in CIDR form<input name="cidr" className="field ident mt-1" required placeholder="192.168.56.0/24" />
          <span className="muted text-xs">Private addresses only, /{status.min_prefix} or smaller.</span>
        </label>
        <label className="block">Interface
          <select name="interface" className="field ident mt-1">
            {status.interfaces.map((i) => <option key={i.name} value={i.name}>{i.name}{i.present ? (i.up ? ", up" : ", down") : ", not present"}</option>)}
          </select>
        </label>
        <label className="block">Who authorised this assessment<textarea name="authorization_note" className="field mt-1" rows={3} required minLength={10} maxLength={500} placeholder="I own these virtual machines. Course lab, authorised for this term." /></label>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary">Register scope</button></div>
      </form>
    </Modal>
  );
}

export function ScanDialog({ status, scope, onClose, onStarted }: { status: Status; scope: Scope; onClose: () => void; onStarted: () => void }) {
  const preflight = useResource<Preflight>(`/live/scopes/${scope.id}/preflight`);
  const usable = (key: string, privileged: boolean) => (privileged ? status.helper.available : key === "discovery" || status.nmap);
  const [profile, setProfile] = useState(status.nmap ? "standard" : "discovery");
  const [targets, setTargets] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [authorized, setAuthorized] = useState(false);
  const [isolated, setIsolated] = useState(false);
  const [lookup, setLookup] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const ready = preflight.data?.ready && authorized && isolated && confirmation.trim() === scope.cidr && !busy;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    api
      .post("/live/scans", { scope_id: scope.id, profile, targets: targets.split(/[\s,]+/).filter(Boolean), confirm_cidr: confirmation.trim(), authorized, isolation_confirmed: isolated, lookup_cves: lookup })
      .then(onStarted, (e: Error) => {
        setError(e.message);
        setBusy(false);
      });
  };

  return (
    <Modal title={`Scan ${scope.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4 text-sm">
        <fieldset>
          <legend className="font-semibold">Profile</legend>
          {status.profiles.map((p) => (
            <label key={p.key} className={`mt-1.5 flex gap-3 rounded-md border px-3 py-2 transition-colors ${profile === p.key ? "border-cyan bg-raised" : "border-line bg-deep"} ${usable(p.key, p.privileged) ? "cursor-pointer hover:border-edge" : "opacity-50"}`}>
              <input className="accent-cyan" type="radio" name="profile" value={p.key} checked={profile === p.key} disabled={!usable(p.key, p.privileged)} onChange={() => setProfile(p.key)} />
              <span><span className="font-medium">{p.name}</span><span className="muted block text-xs">{p.summary}</span></span>
            </label>
          ))}
          {!status.nmap && <p className="mt-1 text-medium">Nmap is not installed, so only Discovery can run.</p>}
          {!status.helper.available && <p className="muted mt-1 text-xs">{status.helper.reason}</p>}
        </fieldset>
        <label className="block">Targets, optional
          <input className="field ident mt-1" value={targets} onChange={(e) => setTargets(e.target.value)} placeholder={`leave empty for all of ${scope.cidr}`} />
        </label>
        <fieldset>
          <legend className="font-semibold">Pre-scan checks</legend>
          {preflight.loading && <div><p className="muted">Checking the network</p><div aria-hidden className="skeleton mt-1 h-16" /></div>}
          {preflight.error && <Notice tone="error">{preflight.error.message}</Notice>}
          <ul className="mt-1">
            {preflight.data?.checks.map((c) => (
              <li key={c.name} className="flex gap-2 py-0.5">
                {c.passed ? <Check size={15} className="mt-0.5 shrink-0 text-ok" aria-label="Passed" /> : <X size={15} className="mt-0.5 shrink-0 text-critical" aria-label="Failed" />}
                <span>{c.name}<span className="muted">: {c.detail}</span></span>
              </li>
            ))}
          </ul>
          {preflight.data && !preflight.data.ready && <button type="button" className="btn mt-1" onClick={preflight.reload}>Run checks again</button>}
        </fieldset>
        <div className="space-y-1.5 [&_input]:accent-cyan">
          <label className="flex gap-2"><input type="checkbox" checked={authorized} onChange={(e) => setAuthorized(e.target.checked)} />I am authorised to scan these machines.</label>
          <label className="flex gap-2"><input type="checkbox" checked={isolated} onChange={(e) => setIsolated(e.target.checked)} />I checked that the target VMs have no NAT or bridged adapter.</label>
          <label className="flex gap-2"><input type="checkbox" checked={lookup} onChange={(e) => setLookup(e.target.checked)} />Look up versions in NVD. Sends only product names and versions to NIST.</label>
        </div>
        <label className="block">Type <span className="ident font-semibold">{scope.cidr}</span> to confirm the scope
          <input className="field ident mt-1" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} autoComplete="off" />
        </label>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="sticky -bottom-5 -mx-5 -mb-5 flex justify-end gap-2 border-t border-line bg-surface px-5 py-3"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={!ready}>Start scan</button></div>
      </form>
    </Modal>
  );
}
