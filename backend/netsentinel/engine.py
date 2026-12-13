import hashlib
import json
import zlib
from dataclasses import dataclass, field

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import audit
from .analysis import checks, diff, matching, risk
from .config import Settings
from .db import Database, utcnow
from .intel.cpe import distribution_packaged, products_from
from .intel.nvd import IntelUnavailable
from .models import Asset, Event, Finding, HostObservation, PortObservation, ScannerOutput, Scan, Scope
from .netinfo import SystemNetwork
from .scanning import vendor
from .scanning.helper_client import HelperClient
from .scanning.nmap import Nmap, ScanCancelled, ScannerError
from .scanning.parser import ParsedHost, ParseError, parse_nmap_xml
from .scanning.probes import NativeProbes, reverse_name
from .scanning.profiles import PROFILES
from .scope.policy import ScopeViolation, build_scope, parse_targets, preflight


@dataclass
class DiscoveredHost:
    ip: str
    mac: str | None = None
    hostname: str | None = None
    methods: dict = field(default_factory=dict)


def match_assets(session: Session, scope_id: int, hosts: list[DiscoveredHost]) -> list[Asset | None]:
    query = select(Asset).where(Asset.scope_id == scope_id).order_by(Asset.last_seen.desc(), Asset.id.desc())
    known = list(session.scalars(query))
    matched: list[Asset | None] = [None] * len(hosts)
    used: set[int] = set()

    def claim(index: int, accept) -> None:
        if matched[index] is not None:
            return
        asset = next((a for a in known if a.id not in used and accept(a)), None)
        if asset is not None:
            matched[index] = asset
            used.add(asset.id)

    for index, host in enumerate(hosts):
        if host.mac:
            claim(index, lambda a: a.mac == host.mac)
    present = {h.mac for h in hosts if h.mac}
    for index, host in enumerate(hosts):
        claim(index, lambda a: a.ip == host.ip and a.mac not in present)
    return matched


def save_discovery(session: Session, scan: Scan, hosts: list[DiscoveredHost], seen_at=None) -> list[HostObservation]:
    seen_at = seen_at or utcnow()
    observations = []
    for host, asset in zip(hosts, match_assets(session, scan.scope_id, hosts)):
        if asset is None:
            asset = Asset(scope_id=scan.scope_id, ip=host.ip, mac=host.mac, first_seen=seen_at, last_seen=seen_at)
            session.add(asset)
            session.flush()
        asset.ip, asset.last_seen = host.ip, seen_at
        asset.mac = host.mac or asset.mac
        asset.hostname = host.hostname or asset.hostname
        observation = HostObservation(
            scan=scan, asset=asset, ip=host.ip, mac=host.mac, vendor=vendor.lookup(host.mac), hostname=host.hostname, methods=host.methods
        )
        session.add(observation)
        observations.append(observation)
    session.commit()
    return observations


def save_enumeration(session: Session, observation: HostObservation, host: ParsedHost, scanned: dict) -> None:
    if host.timed_out:
        return
    observation.enumerated = True
    observation.scanned_ports = {**scanned, "other": host.other_ports}
    observation.os_matches = host.os_matches
    observation.scripts = host.scripts
    observation.hostname = observation.hostname or host.hostname
    if host.mac and not observation.mac:
        observation.mac = host.mac
        observation.vendor = host.vendor or vendor.lookup(host.mac)
        observation.asset.mac = host.mac
    for port in host.ports:
        observation.ports.append(PortObservation(**vars(port)))
    session.commit()


def new_finding(scan: Scan, observation: HostObservation, **values) -> Finding:
    return Finding(scan_id=scan.id, asset_id=observation.asset_id, **values)


def check_findings(scan: Scan, observation: HostObservation) -> list[Finding]:
    matched = [(rule, evidence, port) for port in observation.ports for rule, evidence in checks.port_checks(port)]
    matched += [(rule, evidence, None) for rule, evidence in checks.host_checks(observation.scripts)]
    findings, seen = [], set()
    for rule, evidence, port in matched:
        number = port.port if port else None
        key = f"{rule.key}:{number or 'host'}"
        if key in seen:
            continue
        seen.add(key)
        value, parts = risk.score(rule.rating, "NetSentinel rule rating", "confirmed", False, observation.asset.importance)
        findings.append(
            new_finding(
                scan, observation, key=key, kind="exposure", grade="confirmed", title=rule.title, port=number,
                protocol=port.protocol if port else None, description=rule.title + ".", why=rule.why, remediation=rule.remediation,
                cvss=None, cvss_source=None, severity=risk.band(rule.rating), score=value, score_parts=parts, cia=list(rule.cia),
                evidence=evidence, references=[],
            )
        )
    return findings


def cve_findings(scan: Scan, observation: HostObservation, intel, coverage: dict, cancelled) -> list[Finding]:
    findings, seen = [], set()
    banners = " ".join(filter(None, (f"{p.version or ''} {p.extra_info or ''}" for p in observation.ports))).lower()
    distribution_hint = next((name for name in ("Ubuntu", "Debian") if name.lower() in banners), None)
    for port in observation.ports:
        if port.state != "open" or not (port.product or port.cpes):
            continue
        software = " ".join(filter(None, (port.product, port.version))) or port.service or "unknown"
        where = f"{observation.ip} {port.protocol}/{port.port}"
        products = products_from(port.cpes, port.version)
        if not products:
            coverage["unmatched"].append({"where": where, "software": software, "reason": "Nmap gave no application CPE."})
            continue
        if not any(p.version for p in products):
            coverage["unmatched"].append({"where": where, "software": software, "reason": "The detected version is missing or too vague to match."})
            continue
        for product in (p for p in products if p.version):
            if cancelled():
                raise ScanCancelled("Cancelled by the analyst.")
            try:
                answer = intel.lookup(product.match_string())
            except IntelUnavailable as error:
                coverage["failed"].append({"where": where, "software": software, "reason": str(error)})
                continue
            coverage["queried"].append({"where": where, "cpe": product.match_string(), "fetched_at": answer["fetched_at"], "stale": answer["stale"]})
            for record in answer["records"]:
                key = f"{record['id']}:{port.port}"
                if key in seen or record.get("status") == "Rejected":
                    continue
                applies = matching.applicability(record, product)
                if applies is None:
                    continue
                seen.add(key)
                packaged = distribution_packaged(port.version, port.extra_info, port.product)
                reasons = []
                if packaged:
                    reasons.append("This is a distribution package, which may carry a backported fix under the same version number.")
                if applies.condition:
                    reasons.append(f"NVD says it applies only in combination with: {applies.condition}.")
                if product.reported_range:
                    reasons.append(f"Nmap could only narrow the version to {product.reported_range}; {product.version} was used for the lookup.")
                if not applies.exact:
                    reasons.append("NVD lists the product without a version range.")
                grade = "possible" if reasons else "version_match"
                metric = matching.choose_metric(record)
                kev = bool(record.get("kev_added"))
                value, parts = risk.score(metric["score"], metric["source"] or "CVSS", grade, kev, observation.asset.importance)
                fix = f" NVD records the fix from version {applies.fixed_in}." if applies.fixed_in else ""
                evidence = checks.port_evidence(port) + [
                    {"source": "NVD match", "detail": f"{product.match_string()} fetched {answer['fetched_at']}" + (" (cached copy, NVD unreachable)" if answer["stale"] else "")}
                ]
                if not packaged and distribution_hint:
                    evidence.append({"source": "Check before acting", "detail": f"Another service on this host identifies {distribution_hint}. This package may carry distribution backports."})
                evidence += [{"source": "Why this grade", "detail": r} for r in reasons] or [
                    {"source": "Why this grade", "detail": "Product and version fall inside an affected range. The weakness itself was not tested."}
                ]
                findings.append(
                    new_finding(
                        scan, observation, key=key, kind="cve", grade=grade, title=f"{record['id']} in {software}", port=port.port,
                        protocol=port.protocol, cve_id=record["id"], description=record["description"],
                        why=f"The service on {port.protocol.upper()} {port.port} reports a version that NVD lists as affected.",
                        remediation=f"Upgrade {port.product or product.product} to a supported release that fixes {record['id']}.{fix} Check the vendor or distribution advisory, and limit who can reach port {port.port} until then.",
                        cvss=metric["score"], cvss_source=metric["source"], cvss_vector=metric["vector"],
                        severity=risk.band(metric["score"]), kev=kev, score=value, score_parts=parts,
                        references=record["references"], cia=matching.cia_from_vector(metric["vector"]), evidence=evidence,
                    )
                )
    return findings


def host_state(observation: HostObservation, older: list[HostObservation]) -> dict:
    scanned, ports = {}, {}
    for source in (observation, *older):
        if not source.enumerated:
            continue
        for protocol, spec in source.scanned_ports.items():
            if protocol == "other" or protocol in scanned:
                continue
            scanned[protocol] = spec
            for port in source.ports:
                if port.protocol == protocol:
                    ports[(protocol, port.port)] = {"state": port.state, "service": port.service, "product": port.product, "version": port.version}
    return {
        "ip": observation.ip,
        "mac": observation.mac,
        "methods": [m for m, r in observation.methods.items() if r.get("responded")],
        "enumerated": bool(scanned),
        "scanned": scanned,
        "ports": ports,
    }


def previous_state(older: list[Scan]) -> dict:
    hosts: dict[int, dict] = {}
    decided: set[str] = set()
    for index, scan in enumerate(older):
        for observation in scan.hosts:
            if observation.ip in decided or observation.asset_id in hosts:
                continue
            history = [h for earlier in older[index + 1 :] for h in earlier.hosts if h.asset_id == observation.asset_id]
            hosts[observation.asset_id] = host_state(observation, history)
        decided |= set(scan.targets)
    return {"hosts": hosts, "targets": decided}


def detect_changes(session: Session, scan: Scan) -> list[Event]:
    completed = select(Scan).where(Scan.scope_id == scan.scope_id, Scan.status == "completed", Scan.id < scan.id)
    older = list(session.scalars(completed.order_by(Scan.id.desc()).limit(20)))
    if not older:
        return []
    known = set(
        session.scalars(
            select(HostObservation.asset_id).join(Scan).where(Scan.scope_id == scan.scope_id, Scan.id < scan.id, Scan.status == "completed")
        )
    )
    current = {"hosts": {h.asset_id: host_state(h, []) for h in scan.hosts}, "targets": set(scan.targets)}
    events = [
        Event(scope_id=scan.scope_id, scan_id=scan.id, previous_scan_id=older[0].id, **item)
        for item in diff.compare(previous_state(older), current, known)
    ]
    session.add_all(events)
    session.commit()
    return events


class Engine:
    def __init__(self, database: Database, settings: Settings, intel, network=None, probes=None, nmap=None, helper=None, resolver=reverse_name):
        self.database = database
        self.settings = settings
        self.intel = intel
        self.network = network or SystemNetwork()
        self.probes = probes or NativeProbes(settings.ping_concurrency)
        self.nmap = nmap or Nmap(host_timeout=settings.host_timeout_seconds, max_rate=settings.max_rate)
        self.helper = helper or HelperClient(settings.helper_path)
        self.resolver = resolver

    def run(self, scan_id: int, cancelled=lambda: False, lookup_cves: bool = True) -> None:
        with self.database.session() as session:
            scan = session.get(Scan, scan_id)
            scan.status, scan.started_at = "running", utcnow()
            session.commit()
            try:
                self._execute(session, scan, cancelled, lookup_cves)
                scan.status, scan.phase, scan.progress = "completed", "Complete", 1.0
            except ScanCancelled as error:
                session.rollback()
                scan.status, scan.phase, scan.error = "cancelled", "Cancelled", str(error)
            except (ScopeViolation, ScannerError, ParseError) as error:
                session.rollback()
                scan.status, scan.phase, scan.error = "failed", "Failed", str(error)
            except Exception as error:
                session.rollback()
                scan.status, scan.phase, scan.error = "failed", "Failed", f"Unexpected {type(error).__name__}: {error}"[:500]
                raise
            finally:
                scan.finished_at = utcnow()
                session.commit()
                audit.record(session, "scan.finish", scan.status, f"scan {scan.id}", error=scan.error)

    def _update(self, session: Session, scan: Scan, phase: str, progress: float) -> None:
        scan.phase, scan.progress = phase, round(progress, 3)
        session.commit()

    def _execute(self, session: Session, scan: Scan, cancelled, lookup_cves: bool) -> None:
        record = session.get(Scope, scan.scope_id)
        scope = build_scope(record.cidr, record.interface, self.settings)
        check = preflight(scope, self.network)
        if not check.ready:
            failed = "; ".join(f"{c['name']}: {c['detail']}" for c in check.checks if not c["passed"])
            raise ScopeViolation(f"Pre-scan checks failed. {failed}")
        scan.sensor = {"ip": check.sensor_ip, "mac": check.sensor_mac, "interface": scope.interface, "gateway": check.gateway}
        targets = [t for t in parse_targets(scope, scan.targets) if t != check.sensor_ip]
        if not targets:
            raise ScopeViolation("There is nothing to scan besides this machine.")
        scan.targets = targets
        profile = PROFILES[scan.profile]
        if profile.privileged_mode:
            status = self.helper.status()
            if not status["available"]:
                raise ScannerError(status["reason"])
            if status["cidr"] != record.cidr or status["interface"] != record.interface:
                raise ScopeViolation("The privileged helper is configured for a different scope.")
            scan.privileged = True
        elif profile.nmap_args and not self.nmap.available:
            raise ScannerError("Nmap is not installed. Run the Discovery profile, or install Nmap.")

        hosts = self._discover(session, scan, scope, targets, cancelled)
        observations = save_discovery(session, scan, hosts)
        if profile.nmap_args or profile.privileged_mode:
            self._enumerate(session, scan, scope, profile, observations, cancelled)
        self._analyse(session, scan, observations, cancelled, lookup_cves)

    def _discover(self, session, scan, scope, targets, cancelled) -> list[DiscoveredHost]:
        def stage(label, start, width):
            def report(fraction):
                self._update(session, scan, label, start + width * fraction)

            report(0)
            return report

        def guard():
            if cancelled():
                raise ScanCancelled("Cancelled by the analyst.")

        interface = scope.interface
        icmp = self.probes.icmp(targets, interface, cancelled, stage("ICMP echo sweep", 0.0, 0.12))
        guard()
        tcp = self.probes.tcp(targets, cancelled, stage("TCP connection probes", 0.12, 0.12))
        guard()
        arp = self.probes.arp(targets, interface, self.network, cancelled, stage("ARP neighbour resolution", 0.24, 0.1))
        guard()
        scan.methods = ["icmp", "tcp", "arp"]
        scan.commands = [
            {"tool": "ping", "argv": ["ping", "-n", "-c", "1", "-W", "1", "-I", interface, "<each target>"]},
            {"tool": "socket", "argv": ["TCP connect to ports 22, 80, 135, 139, 443, 445, 3389"]},
            {"tool": "ip", "argv": ["ip", "-json", "neigh", "show", "dev", interface]},
        ]
        found = []
        for address in targets:
            methods = {
                "icmp": icmp.get(address, {"responded": False}),
                "tcp": tcp.get(address, {"responded": False}),
                "arp": arp.get(address, {"responded": False}),
            }
            if any(m.get("responded") for m in methods.values()):
                found.append(DiscoveredHost(address, methods["arp"].get("mac"), self.resolver(address), methods))
        return found

    def _enumerate(self, session, scan, scope, profile, observations, cancelled) -> None:
        total = max(len(observations), 1)
        for index, observation in enumerate(observations):
            self._update(session, scan, f"Enumerating {observation.ip}", 0.34 + 0.51 * index / total)
            try:
                if profile.privileged_mode:
                    output, argv = self.helper.scan(profile.privileged_mode, observation.ip, cancelled)
                else:
                    output, argv = self.nmap.scan(profile, observation.ip, scope.interface, cancelled)
                session.add(
                    ScannerOutput(scan_id=scan.id, ip=observation.ip, sha256=hashlib.sha256(output).hexdigest(), size=len(output), content=zlib.compress(output, 9))
                )
                session.commit()
                parsed = parse_nmap_xml(output)
            except (ScannerError, ParseError) as error:
                scan.warnings = [*scan.warnings, f"{observation.ip}: {error}"]
                continue
            scan.commands = [*scan.commands, {"tool": "nmap", "argv": argv}]
            host = next((h for h in parsed.hosts if h.address == observation.ip), None)
            if host is None or host.timed_out:
                scan.warnings = [*scan.warnings, f"{observation.ip}: Nmap returned no complete result."]
                continue
            save_enumeration(session, observation, host, parsed.scanned)
        if observations and not any(o.enumerated for o in observations):
            raise ScannerError("Enumeration failed for every host. " + " ".join(scan.warnings)[:300])

    def _analyse(self, session, scan, observations, cancelled, lookup_cves: bool) -> None:
        coverage = {"queried": [], "unmatched": [], "failed": [], "enabled": lookup_cves}
        for index, observation in enumerate(observations):
            self._update(session, scan, f"Assessing {observation.ip}", 0.85 + 0.13 * index / max(len(observations), 1))
            session.add_all(check_findings(scan, observation))
            if lookup_cves:
                session.add_all(cve_findings(scan, observation, self.intel, coverage, cancelled))
            session.commit()
        for item in coverage["failed"]:
            scan.warnings = [*scan.warnings, f"{item['where']}: {item['reason']}"]
        scan.sensor = {**scan.sensor, "coverage": json.loads(json.dumps(coverage))}
        detect_changes(session, scan)
