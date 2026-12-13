from sqlalchemy import select

from netsentinel import views
from netsentinel.db import Database
from netsentinel.intel.nvd import IntelUnavailable
from netsentinel.models import Asset, AuditEntry, Event, Scan
from netsentinel.scanning.nmap import Nmap
from tests.conftest import FakeNetwork, responding

SERVER = {"192.168.56.20": responding("08:00:27:00:00:20", "icmp", "tcp")}
SILENT = {"192.168.56.41": responding("08:00:27:00:00:41")}


def run(database, engine, scope, profile="standard", targets=None, **options):
    with database.session() as session:
        scan = Scan(scope_id=scope.id, profile=profile, targets=targets or [f"192.168.56.{n}" for n in range(1, 255)])
        session.add(scan)
        session.commit()
        identifier = scan.id
    engine.run(identifier, **options)
    with database.session() as session:
        return session.get(Scan, identifier)


def detail(database, scan_id):
    with database.session() as session:
        return views.scan_detail(session, session.get(Scan, scan_id))


def test_full_scan_persists_hosts_ports_and_graded_findings(database, make_engine, scope, settings):
    engine = make_engine({**SERVER, **SILENT})
    scan = run(database, engine, scope)
    assert scan.status == "completed", scan.error
    assert "192.168.56.1" not in engine.probes.probed
    reopened = Database(database.path)
    result = detail(reopened, scan.id)
    hosts = {h["ip"]: h for h in result["hosts"]}
    assert set(hosts) == {"192.168.56.20", "192.168.56.41"}
    assert hosts["192.168.56.20"]["open_ports"] == ["tcp/21", "tcp/23", "tcp/80"]
    assert not hosts["192.168.56.41"]["methods"]["icmp"]["responded"] and hosts["192.168.56.41"]["methods"]["arp"]["responded"]
    grades = {f["title"]: f["grade"] for f in result["findings"] if f["ip"] == "192.168.56.20"}
    assert grades["CVE-2011-2523 in vsftpd 2.3.4"] == "version_match"
    assert grades["Anonymous FTP login is accepted"] == "confirmed"
    assert {f["grade"] for f in result["findings"] if f["title"].endswith("Apache httpd 2.2.8")} == {"possible"}
    assert any(u["software"].startswith("Linux telnetd") for u in result["coverage"]["unmatched"])
    assert any(c["tool"] == "nmap" and c["argv"][-1] == "192.168.56.20" for c in result["commands"])


def test_second_scan_raises_change_events_and_keeps_asset_identity(database, make_engine, scope):
    run(database, make_engine(SERVER), scope)
    second = run(database, make_engine({**SERVER, **SILENT}), scope)
    third = run(database, make_engine(SILENT), scope)
    with database.session() as session:
        events = {(e.scan_id, e.kind) for e in session.scalars(select(Event))}
        assert len(list(session.scalars(select(Asset)))) == 2
    assert events == {(second.id, "new_device"), (third.id, "device_missing")}


def test_discovery_after_enumeration_keeps_port_history(database, make_engine, scope):
    run(database, make_engine(SERVER), scope)
    run(database, make_engine(SERVER), scope, profile="discovery")
    run(database, make_engine(SERVER), scope)
    with database.session() as session:
        assert list(session.scalars(select(Event))) == []


def test_scan_outside_scope_fails_before_any_probe(database, make_engine, scope):
    engine = make_engine(SERVER)
    scan = run(database, engine, scope, targets=["8.8.8.8"])
    assert scan.status == "failed" and "outside the authorised scope" in scan.error
    assert engine.probes.probed == []


def test_unsafe_network_state_fails_before_any_probe(database, make_engine, scope):
    engine = make_engine(SERVER, network=FakeNetwork(gateway="192.168.56.254"))
    scan = run(database, engine, scope)
    assert scan.status == "failed" and engine.probes.probed == []


def test_cancellation_is_recorded(database, make_engine, scope):
    scan = run(database, make_engine(SERVER), scope, cancelled=lambda: True)
    assert scan.status == "cancelled"
    with database.session() as session:
        assert session.scalars(select(AuditEntry)).first().outcome == "cancelled"


def test_missing_nmap_fails_clearly_but_discovery_still_works(database, make_engine, scope):
    absent = Nmap()
    absent.path = None
    assert "not installed" in run(database, make_engine(SERVER, nmap=absent), scope).error
    assert run(database, make_engine(SERVER, nmap=absent), scope, profile="discovery").status == "completed"


def test_privileged_profile_needs_the_helper(database, make_engine, scope):
    scan = run(database, make_engine(SERVER), scope, profile="os")
    assert scan.status == "failed" and "helper" in scan.error


def test_nvd_outage_is_a_warning_not_a_clean_result(database, make_engine, scope):
    class Down:
        def lookup(self, match_string):
            raise IntelUnavailable("NVD lookup failed (HTTP 503).")

    scan = run(database, make_engine(SERVER, intel=Down()), scope)
    assert scan.status == "completed"
    assert any("503" in w for w in scan.warnings)
    assert detail(database, scan.id)["coverage"]["failed"]


def events_of(database, scan_id):
    with database.session() as session:
        return sorted((e.kind, e.title) for e in session.scalars(select(Event).where(Event.scan_id == scan_id)))


def test_a_failed_scan_does_not_make_a_device_look_familiar(database, make_engine, scope):
    run(database, make_engine(SERVER), scope)
    absent = Nmap()
    absent.path = "/nonexistent/nmap"
    assert run(database, make_engine({**SERVER, **SILENT}, nmap=absent), scope).status == "failed"
    third = run(database, make_engine({**SERVER, **SILENT}), scope)
    assert [kind for kind, _ in events_of(database, third.id)] == ["new_device"]


def test_a_single_host_scan_does_not_disturb_the_history_of_others(database, make_engine, scope):
    everyone = {**SERVER, **SILENT}
    run(database, make_engine(everyone), scope)
    narrow = run(database, make_engine(everyone), scope, targets=["192.168.56.20"])
    full = run(database, make_engine(everyone), scope)
    assert events_of(database, narrow.id) == [] and events_of(database, full.id) == []
    gone = run(database, make_engine(SERVER), scope)
    assert [kind for kind, _ in events_of(database, gone.id)] == ["device_missing"]


def test_a_device_that_moved_keeps_its_identity_when_another_takes_its_address(database, make_engine, scope):
    first = {"192.168.56.30": responding("08:00:27:00:00:aa")}
    swapped = {"192.168.56.30": responding("08:00:27:00:00:bb"), "192.168.56.40": responding("08:00:27:00:00:aa")}
    run(database, make_engine(first), scope)
    second = run(database, make_engine(swapped), scope)
    kinds = [kind for kind, _ in events_of(database, second.id)]
    assert kinds == ["address_changed", "new_device"]


def test_a_replaced_device_at_the_same_address_raises_a_mac_alert(database, make_engine, scope):
    run(database, make_engine({"192.168.56.30": responding("08:00:27:00:00:aa")}), scope)
    second = run(database, make_engine({"192.168.56.30": responding("08:00:27:00:00:bb")}), scope)
    assert [kind for kind, _ in events_of(database, second.id)] == ["mac_changed"]
