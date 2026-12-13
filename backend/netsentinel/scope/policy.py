import ipaddress
import re
from dataclasses import dataclass

from ..config import Settings

PRIVATE_BLOCKS = tuple(ipaddress.ip_network(n) for n in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"))
INTERFACE_NAME = re.compile(r"^[A-Za-z0-9_.-]{1,15}$")
DOTTED_QUAD = re.compile(r"^(\d{1,3}\.){3}\d{1,3}$")


class ScopeViolation(ValueError):
    pass


@dataclass(frozen=True)
class AuthorizedScope:
    network: ipaddress.IPv4Network
    interface: str


def parse_network(text: str, min_prefix: int) -> ipaddress.IPv4Network:
    value = text.strip()
    address, slash, prefix = value.partition("/")
    if not slash or not DOTTED_QUAD.match(address) or not prefix.isdigit():
        raise ScopeViolation("Write the scope as an IPv4 CIDR such as 192.168.56.0/24.")
    try:
        network = ipaddress.IPv4Network(value, strict=True)
    except ValueError:
        raise ScopeViolation(f"{value} is not a network address. Use the first address of the block.") from None
    if not any(network.subnet_of(block) for block in PRIVATE_BLOCKS):
        raise ScopeViolation(f"{network} is not inside a private range. Public networks can never be scanned.")
    if network.prefixlen < min_prefix:
        raise ScopeViolation(f"{network} is too large. The widest allowed scope is /{min_prefix}.")
    return network


def validate_interface(name: str, settings: Settings) -> str:
    if not INTERFACE_NAME.match(name) or name not in settings.allowed_interfaces:
        allowed = ", ".join(settings.allowed_interfaces)
        raise ScopeViolation(f"Interface {name!r} is not allowed for scanning. Allowed: {allowed}.")
    return name


def build_scope(cidr: str, interface: str, settings: Settings) -> AuthorizedScope:
    return AuthorizedScope(parse_network(cidr, settings.min_prefix), validate_interface(interface, settings))


def parse_targets(scope: AuthorizedScope, targets: list[str] | None) -> list[str]:
    if not targets:
        return [str(host) for host in scope.network.hosts()]
    if len(targets) > 256:
        raise ScopeViolation("Too many targets.")
    accepted = []
    for text in targets:
        if not DOTTED_QUAD.match(text):
            raise ScopeViolation(f"{text!r} is not an IPv4 address.")
        try:
            address = ipaddress.IPv4Address(text)
        except ValueError:
            raise ScopeViolation(f"{text!r} is not an IPv4 address.") from None
        if address not in scope.network:
            raise ScopeViolation(f"{address} is outside the authorised scope {scope.network}.")
        if scope.network.prefixlen < 31 and address in (scope.network.network_address, scope.network.broadcast_address):
            raise ScopeViolation(f"{address} is the network or broadcast address.")
        accepted.append(str(address))
    return sorted(set(accepted), key=ipaddress.IPv4Address)


@dataclass(frozen=True)
class Preflight:
    ready: bool
    checks: list[dict]
    sensor_ip: str | None
    sensor_mac: str | None
    gateway: str | None


def preflight(scope: AuthorizedScope, network_info) -> Preflight:
    checks: list[dict] = []

    def check(name: str, passed: bool, detail: str) -> bool:
        checks.append({"name": name, "passed": passed, "detail": detail})
        return passed

    interface = network_info.interfaces().get(scope.interface)
    if not check("Interface exists", interface is not None, scope.interface):
        return Preflight(False, checks, None, None, None)
    check("Interface is up", interface.up, "link is up" if interface.up else "link is down, start a lab VM")
    sensor = next((a for a in interface.addresses if scope.network.subnet_of(a.network)), None)
    check(
        "Sensor is on the scope's segment",
        sensor is not None,
        str(sensor) if sensor else f"no address on {scope.interface} whose subnet contains {scope.network}",
    )
    hosts = [str(h) for h in scope.network.hosts()]
    probe = next((h for h in hosts if not sensor or h != str(sensor.ip)), hosts[0])
    route = network_info.route(probe) if interface.up else {}
    direct = route.get("dev") == scope.interface and "gateway" not in route
    check(
        "Scope is directly connected",
        direct,
        f"route to {probe} uses {route.get('dev', 'no interface')}" + (" through a gateway" if "gateway" in route else ""),
    )
    gateway = network_info.gateway(scope.interface)
    check(
        "No default route on this interface",
        gateway is None,
        "lab segment has no way out from here" if gateway is None else f"default route via {gateway}, not an isolated segment",
    )
    ready = all(c["passed"] for c in checks)
    return Preflight(ready, checks, str(sensor.ip) if sensor else None, interface.mac, gateway)
