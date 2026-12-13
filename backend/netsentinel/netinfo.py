import ipaddress
import json
import subprocess
from dataclasses import dataclass, field


def run_ip(*args: str) -> list:
    result = subprocess.run(["ip", "-json", *args], capture_output=True, text=True, timeout=5)
    if result.returncode != 0:
        return []
    return json.loads(result.stdout or "[]")


@dataclass(frozen=True)
class Interface:
    name: str
    up: bool
    mac: str | None
    addresses: tuple[ipaddress.IPv4Interface, ...] = field(default_factory=tuple)


class SystemNetwork:
    def interfaces(self) -> dict[str, Interface]:
        found = {}
        for link in run_ip("addr", "show"):
            flags = link.get("flags", [])
            addresses = tuple(
                ipaddress.ip_interface(f"{a['local']}/{a['prefixlen']}")
                for a in link.get("addr_info", [])
                if a.get("family") == "inet"
            )
            found[link["ifname"]] = Interface(
                name=link["ifname"],
                up="UP" in flags and "LOWER_UP" in flags,
                mac=link.get("address"),
                addresses=addresses,
            )
        return found

    def route(self, address: str) -> dict:
        routes = run_ip("route", "get", address)
        return routes[0] if routes else {}

    def gateway(self, interface: str) -> str | None:
        for route in run_ip("route", "show", "default"):
            if route.get("dev") == interface:
                return route.get("gateway")
        return None

    def neighbours(self, interface: str) -> dict[str, tuple[str, str]]:
        table = {}
        for entry in run_ip("neigh", "show", "dev", interface):
            mac = entry.get("lladdr")
            state = entry.get("state") or []
            if mac and ":" not in entry.get("dst", ":"):
                table[entry["dst"]] = (mac.lower(), state[0] if state else "UNKNOWN")
        return table
