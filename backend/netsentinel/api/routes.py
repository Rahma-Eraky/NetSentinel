import zlib
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse, PlainTextResponse, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from .. import audit, views
from ..analysis import checks, risk
from ..db import iso
from ..jobs import JobBusy
from ..models import Asset, AuditEntry, Event, Finding, HostObservation, ScannerOutput, Scan, Scope
from ..reporting import model, pdf
from ..scanning.profiles import PROFILES
from ..scope.policy import ScopeViolation, build_scope, parse_targets, preflight
from .schemas import AssetUpdate, EventUpdate, ScanCreate, ScopeCreate

router = APIRouter(prefix="/api")
Space = Literal["live", "demo"]


def database(request: Request, space: str):
    return request.app.state.databases[space]


def require(session, model_class, identifier: int):
    found = session.get(model_class, identifier)
    if found is None:
        raise HTTPException(404, f"{model_class.__name__} {identifier} does not exist.")
    return found


@router.get("/status")
def status(request: Request):
    state = request.app.state
    engine, settings = state.engine, state.settings
    interfaces = engine.network.interfaces()
    return {
        "nmap": engine.nmap.available,
        "helper": engine.helper.status(),
        "nvd_api_key": bool(settings.nvd_api_key),
        "min_prefix": settings.min_prefix,
        "interfaces": [
            {"name": name, "present": name in interfaces, "up": name in interfaces and interfaces[name].up,
             "addresses": [str(a) for a in interfaces[name].addresses] if name in interfaces else []}
            for name in settings.allowed_interfaces
        ],
        "profiles": [{"key": p.key, "name": p.name, "summary": p.summary, "privileged": p.privileged_mode is not None} for p in PROFILES.values()],
        "active_scan": state.jobs.current if state.jobs.busy else None,
    }


@router.get("/{space}/scopes")
def list_scopes(request: Request, space: Space):
    with database(request, space).session() as session:
        return [views.scope_view(s) for s in session.scalars(select(Scope).order_by(Scope.id))]


@router.post("/{space}/scopes", status_code=201)
def create_scope(request: Request, space: Space, body: ScopeCreate):
    if space == "demo":
        raise HTTPException(400, "Demo data is fixed. Create scopes in the live workspace.")
    with database(request, space).session() as session:
        try:
            scope = build_scope(body.cidr, body.interface, request.app.state.settings)
        except ScopeViolation as error:
            audit.record(session, "scope.create", "refused", body.cidr, interface=body.interface, reason=str(error))
            raise HTTPException(422, str(error)) from None
        record = Scope(name=body.name, cidr=str(scope.network), interface=scope.interface, authorization_note=body.authorization_note)
        session.add(record)
        try:
            session.commit()
        except IntegrityError:
            raise HTTPException(409, "That scope is already registered.") from None
        audit.record(session, "scope.create", "accepted", record.cidr, interface=record.interface)
        return views.scope_view(record)


@router.get("/{space}/scopes/{scope_id}/preflight")
def scope_preflight(request: Request, space: Space, scope_id: int):
    with database(request, space).session() as session:
        record = require(session, Scope, scope_id)
        if space == "demo":
            return {"ready": False, "checks": [{"name": "Demonstration scope", "passed": False, "detail": "Demo data cannot be scanned."}]}
        try:
            scope = build_scope(record.cidr, record.interface, request.app.state.settings)
        except ScopeViolation as error:
            return {"ready": False, "checks": [{"name": "Scope policy", "passed": False, "detail": str(error)}]}
        result = preflight(scope, request.app.state.engine.network)
        return {"ready": result.ready, "checks": result.checks, "sensor_ip": result.sensor_ip}


@router.post("/{space}/scans", status_code=202)
def create_scan(request: Request, space: Space, body: ScanCreate):
    state = request.app.state
    if space == "demo":
        raise HTTPException(400, "The demo workspace never touches a network. Switch to the live workspace to scan.")
    with database(request, space).session() as session:
        record = require(session, Scope, body.scope_id)

        def refuse(reason: str, code: int = 422):
            audit.record(session, "scan.request", "refused", record.cidr, profile=body.profile, targets=body.targets[:20], reason=reason)
            raise HTTPException(code, reason)

        if not (body.authorized and body.isolation_confirmed):
            refuse("Confirm that you are authorised and that the lab is isolated.")
        if body.confirm_cidr != record.cidr:
            refuse(f"Type the scope exactly to confirm it: {record.cidr}")
        try:
            scope = build_scope(record.cidr, record.interface, state.settings)
            targets = parse_targets(scope, body.targets)
        except ScopeViolation as error:
            refuse(str(error))
        check = preflight(scope, state.engine.network)
        if not check.ready:
            refuse("Pre-scan checks failed. " + "; ".join(f"{c['name']}: {c['detail']}" for c in check.checks if not c["passed"]), 409)
        profile = PROFILES[body.profile]
        if profile.privileged_mode:
            helper = state.engine.helper.status()
            if not helper["available"]:
                refuse(helper["reason"], 409)
        elif profile.nmap_args and not state.engine.nmap.available:
            refuse("Nmap is not installed. Choose the Discovery profile, or install Nmap.", 409)

        def make() -> int:
            scan = Scan(scope_id=record.id, profile=body.profile, targets=targets)
            session.add(scan)
            session.commit()
            audit.record(session, "scan.request", "accepted", record.cidr, scan=scan.id, profile=body.profile, targets=len(targets))
            return scan.id

        try:
            scan_id = state.jobs.start(make, body.lookup_cves)
        except JobBusy as error:
            refuse(str(error), 409)
        return {"id": scan_id}


@router.get("/{space}/scans")
def list_scans(request: Request, space: Space, scope_id: int | None = None):
    with database(request, space).session() as session:
        query = select(Scan).order_by(Scan.id.desc()).limit(200)
        if scope_id is not None:
            query = query.where(Scan.scope_id == scope_id)
        return [views.scan_view(session, s) for s in session.scalars(query)]


@router.get("/{space}/scans/{scan_id}")
def get_scan(request: Request, space: Space, scan_id: int):
    with database(request, space).session() as session:
        return views.scan_detail(session, require(session, Scan, scan_id))


@router.post("/{space}/scans/{scan_id}/cancel")
def cancel_scan(request: Request, space: Space, scan_id: int):
    if space != "live" or not request.app.state.jobs.cancel(scan_id):
        raise HTTPException(409, "That scan is not running.")
    with database(request, space).session() as session:
        audit.record(session, "scan.cancel", "accepted", f"scan {scan_id}")
    return {"cancelling": True}


def base_rating(finding: Finding) -> tuple[float | None, str]:
    if finding.kind == "cve":
        return finding.cvss, finding.cvss_source or "CVSS"
    rules = (*checks.RULES, checks.ANONYMOUS_FTP, checks.SMB_SIGNING, checks.DISCLOSURE)
    rule = next((r for r in rules if finding.key.startswith(r.key + ":")), None)
    return (rule.rating if rule else None), "NetSentinel rule rating"


@router.patch("/{space}/assets/{asset_id}")
def update_asset(request: Request, space: Space, asset_id: int, body: AssetUpdate):
    with database(request, space).session() as session:
        asset = require(session, Asset, asset_id)
        if "label" in body.model_fields_set:
            asset.label = body.label or None
        if body.importance is not None:
            asset.importance = body.importance
            for finding in session.scalars(select(Finding).where(Finding.asset_id == asset.id)):
                rating, label = base_rating(finding)
                finding.score, finding.score_parts = risk.score(rating, label, finding.grade, finding.kev, asset.importance)
        session.commit()
        audit.record(session, "asset.update", "accepted", asset.ip, label=asset.label, importance=asset.importance)
        return {"id": asset.id, "label": asset.label, "importance": asset.importance}


@router.get("/{space}/assets/{asset_id}/history")
def asset_history(request: Request, space: Space, asset_id: int):
    with database(request, space).session() as session:
        require(session, Asset, asset_id)
        query = select(HostObservation).join(Scan).where(HostObservation.asset_id == asset_id, Scan.status == "completed").order_by(Scan.id.desc())
        return [
            {"scan_id": h.scan_id, "at": iso(h.scan.finished_at), "ip": h.ip, "enumerated": h.enumerated,
             "methods": [m for m, r in h.methods.items() if r.get("responded")],
             "open_ports": [f"{p.protocol}/{p.port}" for p in h.ports if p.state == "open"]}
            for h in session.scalars(query)
        ]


@router.get("/{space}/events")
def list_events(request: Request, space: Space, scope_id: int | None = None):
    with database(request, space).session() as session:
        query = select(Event).order_by(Event.id.desc()).limit(500)
        if scope_id is not None:
            query = query.where(Event.scope_id == scope_id)
        return [views.event_view(session, e) for e in session.scalars(query)]


@router.patch("/{space}/events/{event_id}")
def update_event(request: Request, space: Space, event_id: int, body: EventUpdate):
    with database(request, space).session() as session:
        event = require(session, Event, event_id)
        event.acknowledged = body.acknowledged
        session.commit()
        return views.event_view(session, event)


def completed(session, scan_id: int) -> Scan:
    scan = require(session, Scan, scan_id)
    if scan.status != "completed":
        raise HTTPException(409, f"Scan {scan_id} did not complete, so it cannot be compared or reported.")
    return scan


def comparable(session, before: int, after: int) -> tuple[Scan, Scan]:
    first, second = completed(session, before), completed(session, after)
    if first.scope_id != second.scope_id:
        raise HTTPException(422, "Only scans of the same scope can be compared.")
    if first.id >= second.id:
        raise HTTPException(422, "The earlier scan must come first.")
    return first, second


@router.get("/{space}/compare")
def compare(request: Request, space: Space, before: int, after: int):
    with database(request, space).session() as session:
        return views.comparison(session, *comparable(session, before, after))


@router.get("/{space}/scans/{scan_id}/report.{kind}")
def report(request: Request, space: Space, scan_id: int, kind: Literal["json", "pdf"], compare_to: int | None = None):
    with database(request, space).session() as session:
        scan = completed(session, scan_id)
        earlier = comparable(session, compare_to, scan_id)[0] if compare_to else None
        content = model.build(session, scan, space, earlier)
        audit.record(session, "report.export", "accepted", f"scan {scan.id}", format=kind)
    name = f"netsentinel-{'demo-' if space == 'demo' else ''}scan-{scan_id}.{kind}"
    headers = {"Content-Disposition": f'attachment; filename="{name}"'}
    if kind == "json":
        return JSONResponse(content, headers=headers)
    return Response(pdf.render(content), media_type="application/pdf", headers=headers)


@router.get("/{space}/scans/{scan_id}/raw/{address}")
def raw_output(request: Request, space: Space, scan_id: int, address: str):
    with database(request, space).session() as session:
        found = session.scalars(select(ScannerOutput).where(ScannerOutput.scan_id == scan_id, ScannerOutput.ip == address)).first()
        if found is None:
            raise HTTPException(404, "No scanner output is stored for that device in this scan.")
        audit.record(session, "evidence.export", "accepted", f"scan {scan_id} {found.ip}", sha256=found.sha256)
        headers = {"Content-Disposition": f'attachment; filename="nmap-scan-{scan_id}-{found.ip}.xml"'}
        return Response(zlib.decompress(found.content), media_type="application/xml", headers=headers)


def cell(value) -> str:
    return str(value).replace("|", "\\|").replace("\n", " ")


@router.get("/{space}/audit")
def audit_log(request: Request, space: Space):
    with database(request, space).session() as session:
        entries = session.scalars(select(AuditEntry).order_by(AuditEntry.id.desc()).limit(500))
        return [{"id": e.id, "at": iso(e.at), "action": e.action, "target": e.target, "outcome": e.outcome, "detail": e.detail} for e in entries]


@router.get("/{space}/audit.md")
def audit_markdown(request: Request, space: Space):
    with database(request, space).session() as session:
        lines = ["| Time (UTC) | Action | Target | Result |", "|---|---|---|---|"]
        for entry in session.scalars(select(AuditEntry).order_by(AuditEntry.id)):
            reason = entry.detail.get("reason") or entry.detail.get("error")
            result = f"{entry.outcome}: {reason}" if reason else entry.outcome
            lines.append(f"| {iso(entry.at)} | {cell(entry.action)} | {cell(entry.target)} | {cell(result)} |")
    return PlainTextResponse("\n".join(lines) + "\n", headers={"Content-Disposition": 'attachment; filename="activity-log.md"'})
