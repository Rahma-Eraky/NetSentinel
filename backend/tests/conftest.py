import ipaddress
import stat
from pathlib import Path

import pytest

from netsentinel import demo
from netsentinel.config import Settings
from netsentinel.db import Database
from netsentinel.engine import Engine
from netsentinel.models import Scope
from netsentinel.netinfo import Interface
from netsentinel.scanning.nmap import Nmap

FIXTURES = Path(__file__).with_name("fixtures")


class FakeNetwork:
    def __init__(self, up=True, address="192.168.56.1/24", route=None, gateway=None, neighbours=None):
        self.up, self.address, self.gateway_address = up, address, gateway
        self.route_entry = route if route is not None else {"dev": "vboxnet0"}
        self.table = neighbours or {}

    def interfaces(self):
        return {"vboxnet0": Interface("vboxnet0", self.up, "0a:00:27:00:00:00", (ipaddress.ip_interface(self.address),))}

    def route(self, address):
        return self.route_entry

    def gateway(self, interface):
        return self.gateway_address

    def neighbours(self, interface):
        return self.table


class FakeProbes:
    def __init__(self, hosts):
        self.hosts = hosts
        self.probed = []

    def _answer(self, addresses, method, progress):
        self.probed += list(addresses)
        progress(1.0)
        return {a: self.hosts[a][method] for a in addresses if a in self.hosts and method in self.hosts[a]}

    def icmp(self, addresses, interface, cancelled, progress):
        return self._answer(addresses, "icmp", progress)

    def tcp(self, addresses, cancelled, progress):
        return self._answer(addresses, "tcp", progress)

    def arp(self, addresses, interface, network, cancelled, progress):
        return self._answer(addresses, "arp", progress)


def responding(mac, *methods):
    data = {"arp": {"responded": True, "mac": mac, "state": "REACHABLE"}}
    for method in methods:
        data[method] = {"responded": True}
    return data


@pytest.fixture
def settings(tmp_path):
    return Settings(data_dir=tmp_path / "data")


@pytest.fixture
def database(settings):
    db = Database(settings.data_dir / "test.db")
    yield db
    db.dispose()


@pytest.fixture
def scope(database):
    with database.session() as session:
        record = Scope(name="Lab", cidr="192.168.56.0/24", interface="vboxnet0", authorization_note="Course lab, my own machines.")
        session.add(record)
        session.commit()
        return record


@pytest.fixture
def fake_nmap(tmp_path):
    script = tmp_path / "nmap"
    fixture = FIXTURES / "legacy_host.xml"
    script.write_text(
        "#!/usr/bin/python3\nimport sys\n"
        f"sys.stdout.write(open({str(fixture)!r}).read().replace('192.168.56.20', sys.argv[-1]))\n"
    )
    script.chmod(script.stat().st_mode | stat.S_IXUSR)
    return Nmap(path=str(script), host_timeout=20)


@pytest.fixture
def make_engine(database, settings, fake_nmap):
    def build(hosts, network=None, intel=None, nmap=None):
        return Engine(
            database, settings, intel or demo.recorded_intel(), network=network or FakeNetwork(), probes=FakeProbes(hosts),
            nmap=nmap or fake_nmap, resolver=lambda address: None,
        )

    return build
