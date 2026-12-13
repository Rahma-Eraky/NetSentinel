import errno
import socket
import subprocess
import sys
import time

import pytest

from netsentinel.scanning import probes, vendor
from netsentinel.scanning.nmap import Nmap, ScanCancelled, ScannerError, run_bounded
from netsentinel.scanning.parser import ParseError, parse_nmap_xml, port_in_spec
from netsentinel.scanning.profiles import PROFILES
from tests.conftest import FIXTURES, FakeNetwork

XML = (FIXTURES / "legacy_host.xml").read_bytes()


def test_parses_states_reasons_versions_scripts_and_coverage():
    scan = parse_nmap_xml(XML)
    host = scan.hosts[0]
    ports = {p.port: p for p in host.ports}
    assert scan.scanned == {"tcp": "1-1000,3306,6667"}
    assert ports[21].version == "2.3.4" and ports[21].cpes == ["cpe:/a:vsftpd:vsftpd:2.3.4"]
    assert ports[139].state == "filtered" and ports[139].reason == "no-response"
    assert "Anonymous FTP login allowed" in ports[21].scripts[0]["output"]
    assert host.other_ports == {"closed": 998}
    assert host.scripts[0]["id"] == "smb-security-mode"


@pytest.mark.parametrize(
    "payload",
    [
        b"", b"not xml", b"<html></html>",
        b'<?xml version="1.0"?><!DOCTYPE nmaprun [<!ENTITY a "aaaa">]><nmaprun>&a;</nmaprun>',
        b'<?xml version="1.0"?><!DOCTYPE nmaprun [<!ENTITY x SYSTEM "file:///etc/passwd">]><nmaprun>&x;</nmaprun>',
    ],
)
def test_rejects_hostile_or_broken_output(payload):
    with pytest.raises(ParseError):
        parse_nmap_xml(payload)


def test_port_specification_membership():
    assert port_in_spec(21, "1,3-4,20-30") and port_in_spec(1, "1,3-4")
    assert not port_in_spec(2, "1,3-4") and not port_in_spec(80, "")


@pytest.mark.parametrize("key", ["quick", "standard", "full"])
def test_nmap_arguments_are_bounded_and_fixed(key):
    command = Nmap(path="/usr/bin/nmap").command(PROFILES[key], "192.168.56.20", "vboxnet0")
    assert command[-1] == "192.168.56.20"
    assert {"--host-timeout", "--max-rate", "--max-retries", "-e"} <= set(command)
    assert "-sS" not in command and "-O" not in command


@pytest.mark.parametrize("target", ["192.168.56.20;id", "-oN", "host.example", "192.168.56.0/24"])
def test_nmap_refuses_anything_that_is_not_one_address(target):
    with pytest.raises(ValueError):
        Nmap(path="/usr/bin/nmap").command(PROFILES["quick"], target, "vboxnet0")


def test_missing_nmap_is_reported():
    scanner = Nmap()
    scanner.path = None
    with pytest.raises(ScannerError, match="not installed"):
        scanner.scan(PROFILES["quick"], "192.168.56.20", "vboxnet0", lambda: False)


def test_arguments_are_never_interpreted_by_a_shell(tmp_path):
    marker = tmp_path / "pwned"
    output = run_bounded([sys.executable, "-c", "import sys; print(sys.argv[1])", f"; touch {marker}"], 10, lambda: False)
    assert b"touch" in output and not marker.exists()


def test_runner_enforces_the_time_limit():
    started = time.monotonic()
    with pytest.raises(ScannerError, match="exceeding"):
        run_bounded([sys.executable, "-c", "import time; time.sleep(30)"], 1, lambda: False)
    assert time.monotonic() - started < 10


def test_runner_stops_when_cancelled():
    with pytest.raises(ScanCancelled):
        run_bounded([sys.executable, "-c", "import time; time.sleep(30)"], 20, lambda: True)


def test_runner_reports_scanner_failure():
    with pytest.raises(ScannerError, match="boom"):
        run_bounded([sys.executable, "-c", "import sys; sys.exit('boom')"], 10, lambda: False)


def test_tcp_probe_reads_accept_and_refuse_on_loopback():
    with socket.socket() as server:
        server.bind(("127.0.0.1", 0))
        server.listen()
        port = server.getsockname()[1]
        assert probes.tcp_probe("127.0.0.1", (port,)) == {"responded": True, "port": port, "reply": "connection accepted"}
    assert probes.tcp_probe("127.0.0.1", (port,))["reply"] == "connection refused"


def test_icmp_probe_parses_ping_output(monkeypatch):
    seen = {}

    def fake(command, **options):
        seen["command"] = command
        return subprocess.CompletedProcess(command, 0, "64 bytes from 192.168.56.20: icmp_seq=1 ttl=64 time=0.42 ms\n", "")

    monkeypatch.setattr(probes.subprocess, "run", fake)
    assert probes.icmp_probe("192.168.56.20", "vboxnet0") == {"responded": True, "ttl": 64, "rtt_ms": 0.42}
    assert seen["command"][-3:] == ["-I", "vboxnet0", "192.168.56.20"]


def test_arp_counts_only_freshly_confirmed_neighbours(monkeypatch):
    monkeypatch.setattr(probes, "trigger_resolution", lambda addresses: None)
    monkeypatch.setattr(probes, "NEIGHBOUR_SETTLE_SECONDS", 0)
    network = FakeNetwork(neighbours={"192.168.56.20": ("08:00:27:aa:bb:cc", "REACHABLE"), "192.168.56.21": ("08:00:27:aa:bb:cd", "STALE"), "192.168.56.99": ("x", "REACHABLE")})
    result = probes.NativeProbes().arp(["192.168.56.20", "192.168.56.21"], "vboxnet0", network, lambda: False, lambda f: None)
    assert result["192.168.56.20"]["responded"] and not result["192.168.56.21"]["responded"]
    assert "192.168.56.99" not in result


def test_vendor_lookup_does_not_guess():
    assert vendor.lookup("02:00:00:00:00:01") == "Locally administered address"
    assert vendor.lookup(None) is None and vendor.lookup("junk") is None
