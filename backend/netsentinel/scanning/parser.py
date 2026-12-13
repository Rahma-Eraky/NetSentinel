from dataclasses import dataclass, field

from defusedxml import ElementTree
from defusedxml.common import DefusedXmlException

PORT_STATES = {"open", "closed", "filtered", "unfiltered", "open|filtered", "closed|filtered"}


class ParseError(ValueError):
    pass


@dataclass
class ParsedPort:
    protocol: str
    port: int
    state: str
    reason: str = ""
    service: str | None = None
    product: str | None = None
    version: str | None = None
    extra_info: str | None = None
    tunnel: str | None = None
    confidence: int | None = None
    cpes: list[str] = field(default_factory=list)
    scripts: list[dict] = field(default_factory=list)


@dataclass
class ParsedHost:
    address: str
    status: str
    mac: str | None = None
    vendor: str | None = None
    hostname: str | None = None
    ports: list[ParsedPort] = field(default_factory=list)
    os_matches: list[dict] = field(default_factory=list)
    scripts: list[dict] = field(default_factory=list)
    other_ports: dict[str, int] = field(default_factory=dict)
    timed_out: bool = False


@dataclass
class ParsedScan:
    scanned: dict[str, str]
    hosts: list[ParsedHost]
    version: str | None = None


def clip(value: str | None, limit: int = 300) -> str | None:
    if value is None:
        return None
    return "".join(c for c in value if c.isprintable() or c in "\n\t")[:limit]


def scripts_of(element) -> list[dict]:
    return [{"id": clip(s.get("id"), 80), "output": clip(s.get("output"), 2000)} for s in element.findall("script")]


def parse_port(element) -> ParsedPort | None:
    state = element.find("state")
    number = element.get("portid", "")
    if state is None or not number.isdigit() or state.get("state") not in PORT_STATES:
        return None
    port = ParsedPort(
        protocol=clip(element.get("protocol"), 8) or "tcp",
        port=int(number),
        state=state.get("state"),
        reason=clip(state.get("reason"), 40) or "",
        scripts=scripts_of(element),
    )
    service = element.find("service")
    if service is not None:
        port.service = clip(service.get("name"), 80)
        port.product = clip(service.get("product"), 120)
        port.version = clip(service.get("version"), 80)
        port.extra_info = clip(service.get("extrainfo"), 160)
        port.tunnel = clip(service.get("tunnel"), 16)
        port.confidence = int(service.get("conf")) if service.get("conf", "").isdigit() else None
        port.cpes = [clip(c.text, 200) for c in service.findall("cpe") if c.text]
    return port


def parse_host(element) -> ParsedHost | None:
    addresses = {a.get("addrtype"): a for a in element.findall("address")}
    if "ipv4" not in addresses:
        return None
    status = element.find("status")
    host = ParsedHost(
        address=addresses["ipv4"].get("addr"),
        status=status.get("state") if status is not None else "unknown",
        timed_out=element.get("timedout") == "true",
    )
    if "mac" in addresses:
        host.mac = addresses["mac"].get("addr", "").lower() or None
        host.vendor = clip(addresses["mac"].get("vendor"), 120)
    name = element.find("hostnames/hostname")
    if name is not None:
        host.hostname = clip(name.get("name"), 200)
    ports = element.find("ports")
    if ports is not None:
        for extra in ports.findall("extraports"):
            count = extra.get("count", "0")
            host.other_ports[extra.get("state", "unknown")] = int(count) if count.isdigit() else 0
        host.ports = [p for p in map(parse_port, ports.findall("port")) if p]
    for match in element.findall("os/osmatch")[:3]:
        classes = match.findall("osclass")
        accuracy = match.get("accuracy", "0")
        host.os_matches.append(
            {
                "name": clip(match.get("name"), 160),
                "accuracy": int(accuracy) if accuracy.isdigit() else 0,
                "type": clip(classes[0].get("type"), 60) if classes else None,
                "cpes": [clip(c.text, 200) for k in classes for c in k.findall("cpe") if c.text][:4],
            }
        )
    script_root = element.find("hostscript")
    if script_root is not None:
        host.scripts = scripts_of(script_root)
    return host


def parse_nmap_xml(data: bytes) -> ParsedScan:
    try:
        root = ElementTree.fromstring(data, forbid_dtd=False, forbid_entities=True, forbid_external=True)
    except (ElementTree.ParseError, DefusedXmlException) as error:
        raise ParseError(f"Unreadable scanner output: {type(error).__name__}") from None
    if root.tag != "nmaprun":
        raise ParseError("This is not Nmap XML output.")
    scanned = {i.get("protocol"): i.get("services", "") for i in root.findall("scaninfo")}
    hosts = [h for h in map(parse_host, root.findall("host")) if h]
    return ParsedScan(scanned=scanned, hosts=hosts, version=clip(root.get("version"), 20))


def port_in_spec(port: int, spec: str) -> bool:
    for part in spec.split(","):
        low, _, high = part.partition("-")
        if low.isdigit() and int(low) <= port <= int(high if high.isdigit() else low):
            return True
    return False
