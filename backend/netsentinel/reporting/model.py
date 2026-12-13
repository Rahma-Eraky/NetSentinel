from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import views
from ..analysis.risk import GRADE_FACTORS, KEV_BONUS
from ..db import iso, utcnow
from ..models import Event, Scan

LIMITATIONS = [
    "A host that did not answer was not observed. That does not prove it is absent.",
    "Version matches compare reported versions with NVD ranges. The weakness is not tested and exploitability is not claimed.",
    "Since April 2026 NIST enriches only prioritised CVEs. CVEs without product data cannot be matched.",
    "Distributions often backport fixes without changing the upstream version number.",
    "Network relationships shown are reachability and addressing. Physical cabling and switches are not observed.",
    "The assessment reflects the moment of the scan and only the ports the profile covered.",
]
GRADES = {
    "confirmed": "A non-intrusive check observed the condition itself.",
    "version_match": "Product and exact version fall in a range NVD lists as affected. Not verified on the host.",
    "possible": "The match is weakened by a distribution package, a platform condition or a missing version range.",
}


DEMO_NOTE = "These are generated teaching records. No probe or scanner ran. Only the analysis steps below were applied to them."


def methodology(scan: Scan, demo: bool = False) -> list[str]:
    steps = [DEMO_NOTE] if demo else [
        "Scope was checked against private address space, the allowed interface and the routing table before any probe.",
        "Hosts were probed by ICMP echo, TCP connection attempts and ARP neighbour resolution, recorded separately.",
    ]
    if not demo and scan.profile != "discovery":
        steps.append(f"Ports and services were enumerated with the {scan.profile} profile using Nmap" + (" through the privileged helper." if scan.privileged else " without privileges."))
    steps.append("Services with a concrete version and CPE were compared with NVD records, and rule checks were applied to observed evidence.")
    steps.append(
        "Findings are ranked by base score times evidence factor ("
        + ", ".join(f"{k.replace('_', ' ')} {v}" for k, v in GRADE_FACTORS.items())
        + f"), plus {KEV_BONUS} for CISA KEV entries and the analyst's asset importance, limited to 0 to 10."
    )
    return steps


def build(session: Session, scan: Scan, space: str, compare_to: Scan | None = None) -> dict:
    detail = views.scan_detail(session, scan)
    events = session.scalars(select(Event).where(Event.scan_id == scan.id).order_by(Event.id))
    report = {
        "product": "NetSentinel",
        "data_kind": "demonstration data, not from a real network" if space == "demo" else "live assessment",
        "generated_at": iso(utcnow()),
        "scope": detail["scope"],
        "scan": detail["scan"],
        "sensor": detail["sensor"],
        "methodology": methodology(scan, space == "demo"),
        "evidence_grades": GRADES,
        "exposure": views.exposure(detail),
        "assets": detail["hosts"],
        "findings": detail["findings"],
        "changes": [views.event_view(session, e) for e in events],
        "coverage": detail["coverage"],
        "commands": detail["commands"],
        "scanner_output": detail["outputs"],
        "limitations": LIMITATIONS,
    }
    if compare_to:
        report["comparison"] = views.comparison(session, compare_to, scan)
    return report
