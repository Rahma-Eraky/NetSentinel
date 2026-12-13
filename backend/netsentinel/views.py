from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .analysis import risk, topology
from .db import iso
from .models import Asset, Event, Finding, HostObservation, ScannerOutput, Scan, Scope
from .scanning.parser import port_in_spec


def scope_view(scope: Scope) -> dict:
    return {"id": scope.id, "name": scope.name, "cidr": scope.cidr, "interface": scope.interface,
            "authorization_note": scope.authorization_note, "created_at": iso(scope.created_at)}


def scan_view(session: Session, scan: Scan) -> dict:
    hosts = session.scalar(select(func.count()).select_from(HostObservation).where(HostObservation.scan_id == scan.id))
    findings = session.scalar(select(func.count()).select_from(Finding).where(Finding.scan_id == scan.id))
    changes = session.scalar(select(func.count()).select_from(Event).where(Event.scan_id == scan.id))
    duration = (scan.finished_at - scan.started_at).total_seconds() if scan.started_at and scan.finished_at else None
    return {
        "id": scan.id, "scope_id": scan.scope_id, "profile": scan.profile, "status": scan.status, "phase": scan.phase,
        "progress": scan.progress, "targets": len(scan.targets), "methods": scan.methods, "privileged": scan.privileged,
        "error": scan.error, "warnings": scan.warnings, "created_at": iso(scan.created_at), "started_at": iso(scan.started_at),
        "finished_at": iso(scan.finished_at), "duration_seconds": duration, "host_count": hosts, "finding_count": findings,
        "change_count": changes,
    }


def port_view(port) -> dict:
    return {
        "protocol": port.protocol, "port": port.port, "state": port.state, "reason": port.reason, "service": port.service,
        "product": port.product, "version": port.version, "extra_info": port.extra_info, "tunnel": port.tunnel,
        "confidence": port.confidence, "cpes": port.cpes, "scripts": port.scripts,
    }


def finding_view(finding: Finding, ip: str | None = None) -> dict:
    return {
        "id": finding.id, "asset_id": finding.asset_id, "ip": ip, "key": finding.key, "kind": finding.kind, "grade": finding.grade,
        "title": finding.title, "port": finding.port, "protocol": finding.protocol, "cve_id": finding.cve_id,
        "description": finding.description, "why": finding.why, "remediation": finding.remediation, "cvss": finding.cvss,
        "cvss_source": finding.cvss_source, "cvss_vector": finding.cvss_vector, "severity": finding.severity, "kev": finding.kev,
        "score": finding.score, "score_parts": finding.score_parts, "references": finding.references, "cia": finding.cia,
        "evidence": finding.evidence,
    }


def ranked(findings: list[Finding]) -> list[Finding]:
    return sorted(findings, key=lambda f: (f.score is None, -(f.score or 0), f.key))


def host_risk(findings: list[Finding], enumerated: bool) -> dict:
    if not enumerated:
        return {"level": "unknown", "score": None, "findings": len(findings), "unassessed": 0}
    scores = [f.score for f in findings if f.score is not None]
    level = risk.band(max(scores)) if scores else ("unassessed" if findings else "none")
    return {"level": level, "score": max(scores, default=None), "findings": len(findings), "unassessed": len(findings) - len(scores)}


def host_view(observation: HostObservation, findings: list[Finding], sensor: dict) -> dict:
    asset = observation.asset
    open_ports = [p for p in observation.ports if p.state == "open"]
    role = topology.infer_role(observation.ip, sensor.get("gateway"), observation.ports, observation.os_matches)
    return {
        "asset_id": asset.id, "ip": observation.ip, "mac": observation.mac, "vendor": observation.vendor,
        "hostname": observation.hostname, "label": asset.label, "importance": asset.importance,
        "methods": observation.methods, "enumerated": observation.enumerated, "scanned_ports": observation.scanned_ports,
        "os_matches": observation.os_matches, "role": role, "open_ports": [f"{p.protocol}/{p.port}" for p in open_ports],
        "services": sorted({p.service for p in open_ports if p.service}), "ports": [port_view(p) for p in observation.ports],
        "risk": host_risk(findings, observation.enumerated), "first_seen": iso(asset.first_seen), "last_seen": iso(asset.last_seen),
    }


def scan_detail(session: Session, scan: Scan) -> dict:
    by_asset: dict[int, list[Finding]] = {}
    for finding in scan.findings:
        by_asset.setdefault(finding.asset_id, []).append(finding)
    hosts = sorted(scan.hosts, key=lambda h: tuple(int(x) for x in h.ip.split(".")))
    scope = session.get(Scope, scan.scope_id)
    views = [host_view(h, by_asset.get(h.asset_id, []), scan.sensor) for h in hosts]
    address = {h.asset_id: h.ip for h in hosts}
    return {
        "scan": scan_view(session, scan),
        "scope": scope_view(scope),
        "sensor": {k: v for k, v in scan.sensor.items() if k != "coverage"},
        "coverage": scan.sensor.get("coverage", {"queried": [], "unmatched": [], "failed": [], "enabled": False}),
        "commands": scan.commands,
        "outputs": [
            {"ip": o.ip, "sha256": o.sha256, "size": o.size}
            for o in session.scalars(select(ScannerOutput).where(ScannerOutput.scan_id == scan.id).order_by(ScannerOutput.id))
        ],
        "hosts": views,
        "findings": [finding_view(f, address.get(f.asset_id)) for f in ranked(scan.findings)],
    }


def event_view(session: Session, event: Event) -> dict:
    asset = session.get(Asset, event.asset_id) if event.asset_id else None
    return {
        "id": event.id, "scan_id": event.scan_id, "previous_scan_id": event.previous_scan_id, "asset_id": event.asset_id,
        "ip": asset.ip if asset else None, "kind": event.kind, "level": event.level, "title": event.title,
        "detail": event.detail, "acknowledged": event.acknowledged, "created_at": iso(event.created_at),
    }


def exposure(detail: dict) -> dict:
    findings = detail["findings"]
    severities = {k: sum(1 for f in findings if f["severity"] == k) for k in ("critical", "high", "medium", "low", "unassessed")}
    return {
        "hosts": len(detail["hosts"]),
        "enumerated": sum(1 for h in detail["hosts"] if h["enumerated"]),
        "open_ports": sum(len(h["open_ports"]) for h in detail["hosts"]),
        "findings": len(findings),
        "severities": severities,
    }


SCRIPT_RULES = ("ftp-anonymous:", "version-disclosure:", "smb-signing:")
SCRIPT_PROFILES = {"standard", "full"}


def rechecked(finding: dict, detail: dict) -> bool:
    host = next((h for h in detail["hosts"] if h["asset_id"] == finding["asset_id"]), None)
    if not host or not host["enumerated"]:
        return False
    number, protocol = finding["port"], finding["protocol"]
    if number is not None and not port_in_spec(number, host["scanned_ports"].get(protocol, "")):
        return False
    if finding["key"].startswith(SCRIPT_RULES) and detail["scan"]["profile"] not in SCRIPT_PROFILES:
        return False
    if finding["kind"] != "cve":
        return True
    coverage = detail["coverage"]
    if not coverage.get("enabled"):
        return False
    if f"{protocol}/{number}" not in host["open_ports"]:
        return True
    where = f"{host['ip']} {protocol}/{number}"
    unanswered = coverage.get("failed", []) + coverage.get("unmatched", [])
    return any(q["where"] == where for q in coverage.get("queried", [])) and not any(u["where"] == where for u in unanswered)


def comparison(session: Session, before: Scan, after: Scan) -> dict:
    old, new = scan_detail(session, before), scan_detail(session, after)
    old_hosts = {h["asset_id"]: h for h in old["hosts"]}
    new_hosts = {h["asset_id"]: h for h in new["hosts"]}
    identity = lambda f: (f["asset_id"], f["key"])
    old_findings = {identity(f): f for f in old["findings"]}
    new_findings = {identity(f): f for f in new["findings"]}
    resolved, unverified = [], []
    for key, finding in old_findings.items():
        if key not in new_findings:
            (resolved if rechecked(finding, new) else unverified).append(finding)
    ports = lambda hosts: {(a, p) for a, h in hosts.items() for p in h["open_ports"]}
    addresses = {a: h["ip"] for a, h in {**old_hosts, **new_hosts}.items()}
    return {
        "before": {**old["scan"], "exposure": exposure(old)},
        "after": {**new["scan"], "exposure": exposure(new)},
        "resolved": resolved,
        "unverified": unverified,
        "introduced": [f for k, f in new_findings.items() if k not in old_findings],
        "persisting": [f for k, f in new_findings.items() if k in old_findings],
        "ports_opened": [{"ip": addresses[a], "port": p} for a, p in sorted(ports(new_hosts) - ports(old_hosts))],
        "ports_closed": [{"ip": addresses[a], "port": p} for a, p in sorted(ports(old_hosts) - ports(new_hosts))],
        "hosts_added": [new_hosts[a]["ip"] for a in new_hosts.keys() - old_hosts.keys()],
        "hosts_not_observed": [old_hosts[a]["ip"] for a in old_hosts.keys() - new_hosts.keys()],
    }
