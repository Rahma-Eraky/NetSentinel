import json
from datetime import datetime, timedelta
from pathlib import Path

from sqlalchemy import select

from ..db import Database
from ..engine import DiscoveredHost, check_findings, cve_findings, detect_changes, save_discovery, save_enumeration
from ..intel.nvd import RecordedIntel
from ..models import Capture, Scan, Scope
from ..traffic import service, synthetic
from ..scanning.parser import ParsedHost, ParsedPort
from .scenarios import CIDR, SCANNED, SCENARIOS, SENSOR

RECORDED = Path(__file__).with_name("nvd_recorded.json")
FIRST_DAY = datetime(2026, 11, 2, 9, 0)


def recorded_intel() -> RecordedIntel:
    data = json.loads(RECORDED.read_text())
    return RecordedIntel(data["queries"], data["fetched_at"])


def build_port(spec: dict) -> ParsedPort:
    return ParsedPort(
        protocol="tcp", port=spec["port"], state="open", reason="syn-ack", service=spec["service"], product=spec.get("product"),
        version=spec.get("version"), extra_info=spec.get("extra"), cpes=spec.get("cpes", []), confidence=10, scripts=spec.get("scripts", []),
    )


def build_methods(mac: str, seen: tuple[str, ...], first_port: int) -> dict:
    return {
        "icmp": {"responded": True, "ttl": 64, "rtt_ms": 0.4} if "icmp" in seen else {"responded": False},
        "tcp": {"responded": True, "port": first_port, "reply": "connection accepted"} if "tcp" in seen else {"responded": False},
        "arp": {"responded": True, "mac": mac, "state": "REACHABLE"},
    }


def seed_captures(database: Database) -> None:
    with database.session() as session:
        if session.scalars(select(Capture)).first():
            return
        session.add(service.build("Synthetic baseline, normal activity", synthetic.baseline(), synthetic=True))
        session.add(service.build("Synthetic incident", synthetic.incident(), synthetic=True))
        session.commit()


def seed(database: Database) -> None:
    seed_captures(database)
    with database.session() as session:
        if session.scalars(select(Scope)).first():
            return
        scope = Scope(
            name="Demonstration lab", cidr=CIDR, interface="demo0",
            authorization_note="Fictional network. These records were generated for teaching and no traffic was sent.",
            created_at=FIRST_DAY,
        )
        session.add(scope)
        session.commit()
        intel = recorded_intel()
        for index, scenario in enumerate(SCENARIOS):
            started = FIRST_DAY + timedelta(days=7 * index)
            targets = [f"10.77.0.{n}" for n in range(1, 255) if f"10.77.0.{n}" != SENSOR["ip"]]
            scan = Scan(
                scope_id=scope.id, profile="standard", status="completed", phase="Complete", progress=1.0, targets=targets,
                methods=["icmp", "tcp", "arp"], commands=[], sensor={**SENSOR, "scenario": {"title": scenario["title"], "lesson": scenario["lesson"]}},
                created_at=started, started_at=started, finished_at=started + timedelta(seconds=scenario["duration"]),
            )
            session.add(scan)
            session.commit()
            discovered = [
                DiscoveredHost(h["ip"], h["mac"], h.get("name"), build_methods(h["mac"], h["seen"], h["ports"][0]["port"] if h["ports"] else 80))
                for h in scenario["hosts"]
            ]
            observations = save_discovery(session, scan, discovered, seen_at=started)
            for observation, host in zip(observations, scenario["hosts"]):
                parsed = ParsedHost(
                    address=host["ip"], status="up", ports=[build_port(p) for p in host["ports"]],
                    os_matches=host.get("os", []), scripts=host.get("scripts", []), other_ports={"closed": 1000 - len(host["ports"])},
                )
                save_enumeration(session, observation, parsed, {"tcp": SCANNED})
            coverage = {"queried": [], "unmatched": [], "failed": [], "enabled": True}
            for observation in observations:
                session.add_all(check_findings(scan, observation))
                session.add_all(cve_findings(scan, observation, intel, coverage, lambda: False))
                session.commit()
            scan.sensor = {**scan.sensor, "coverage": coverage}
            session.commit()
            for event in detect_changes(session, scan):
                event.created_at = scan.finished_at
            session.commit()
