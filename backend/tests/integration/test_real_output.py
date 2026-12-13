import hashlib
import zlib

import pytest
from sqlalchemy import select

from netsentinel import views
from netsentinel.models import Scan, ScannerOutput
from netsentinel.scanning.nmap import Nmap
from netsentinel.scanning.parser import parse_nmap_xml, port_in_spec
from tests.conftest import FIXTURES, responding

REAL = FIXTURES / "metasploitable2_nmap_7.98.xml"
TARGET = "192.168.56.102"


def test_parses_output_captured_from_nmap_against_metasploitable2():
    scan = parse_nmap_xml(REAL.read_bytes())
    host = scan.hosts[0]
    ports = {p.port: p for p in host.ports}
    assert scan.version == "7.98" and host.address == TARGET and len(ports) == 23
    assert host.other_ports == {"closed": 977}
    assert port_in_spec(1524, scan.scanned["tcp"]) and not port_in_spec(3632, scan.scanned["tcp"])
    assert (ports[21].product, ports[21].version) == ("vsftpd", "2.3.4")
    assert ports[3306].version == "5.0.51a-3ubuntu5"
    assert ports[5432].version == "8.3.0 - 8.3.7"
    assert ports[1524].service == "bindshell"
    assert any("message_signing: disabled" in s["output"] for s in host.scripts)


class Everything:
    def __init__(self):
        self.asked = []

    def lookup(self, match_string):
        self.asked.append(match_string)
        record = {"id": f"CVE-TEST-{len(self.asked)}", "description": "test record", "metrics": {}, "references": [],
                  "configurations": [{"nodes": [{"cpeMatch": [{"vulnerable": True, "criteria": ":".join(match_string.split(":")[:6]) + ":*:*:*:*:*:*:*"}]}]}]}
        record["configurations"][0]["nodes"][0]["cpeMatch"][0]["versionStartIncluding"] = "0"
        return {"records": [record], "fetched_at": "2026-12-13T00:00:00Z", "stale": False}


@pytest.fixture
def assessed(database, make_engine, scope, tmp_path):
    script = tmp_path / "real-nmap"
    script.write_text(f"#!/bin/sh\ncat '{REAL}'\n")
    script.chmod(0o700)
    intel = Everything()
    engine = make_engine({TARGET: responding("08:00:27:e2:65:a0", "icmp", "tcp")}, intel=intel, nmap=Nmap(path=str(script)))
    with database.session() as session:
        record = Scan(scope_id=scope.id, profile="standard", targets=[TARGET])
        session.add(record)
        session.commit()
        identifier = record.id
    engine.run(identifier)
    with database.session() as session:
        detail = views.scan_detail(session, session.get(Scan, identifier))
        output = session.scalars(select(ScannerOutput)).one()
    assert detail["scan"]["status"] == "completed", detail["scan"]["error"]
    return detail, output, intel


def test_distribution_suffixed_versions_are_looked_up(assessed):
    detail, _, intel = assessed
    assert "cpe:2.3:a:mysql:mysql:5.0.51a" in intel.asked
    assert not any(u["software"].startswith("MySQL") for u in detail["coverage"]["unmatched"])


def test_a_ranged_version_is_never_graded_as_an_exact_match(assessed):
    detail, _, _ = assessed
    postgres = [f for f in detail["findings"] if f["kind"] == "cve" and f["port"] == 5432]
    assert postgres and {f["grade"] for f in postgres} == {"possible"}
    assert any("8.3.0 - 8.3.7" in e["detail"] for e in postgres[0]["evidence"])


def test_distribution_hints_from_other_services_are_shown_as_evidence(assessed):
    detail, _, _ = assessed
    vsftpd = next(f for f in detail["findings"] if f["kind"] == "cve" and f["port"] == 21)
    assert vsftpd["grade"] == "version_match"
    assert any(e["source"] == "Check before acting" for e in vsftpd["evidence"])


def test_the_exact_scanner_output_is_kept_with_its_hash(assessed):
    detail, output, _ = assessed
    content = zlib.decompress(output.content)
    assert content == REAL.read_bytes()
    assert output.sha256 == hashlib.sha256(content).hexdigest() == detail["outputs"][0]["sha256"]
