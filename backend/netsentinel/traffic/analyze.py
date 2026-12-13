from collections import Counter, defaultdict
from datetime import datetime, timezone

from .decode import TCP_ACK, TCP_RST, TCP_SYN, Packet

SCAN_PORTS = 20
SWEEP_HOSTS = 16
DETECTION_WINDOW = 60
LONG_LABEL = 40
LONG_NAMES = 20
MAX_CONVERSATIONS = 200
TIMELINE_BINS = 240


def stamp(value: float) -> str:
    return datetime.fromtimestamp(value, timezone.utc).isoformat().replace("+00:00", "Z")


def direction(packet: Packet, initiators: dict) -> tuple[str, str, int | None]:
    if packet.protocol not in ("TCP", "UDP"):
        return packet.src, packet.dst, None
    key = frozenset(((packet.src, packet.sport), (packet.dst, packet.dport)))
    if key not in initiators:
        if packet.protocol == "TCP" and packet.flags & TCP_SYN:
            client_is_source = not packet.flags & TCP_ACK
        else:
            client_is_source = packet.sport >= packet.dport
        initiators[key] = (packet.src, packet.sport) if client_is_source else (packet.dst, packet.dport)
    if initiators[key] == (packet.src, packet.sport):
        return packet.src, packet.dst, packet.dport
    return packet.dst, packet.src, packet.sport


def within_window(events: list[tuple[float, object]], needed: int) -> dict | None:
    events.sort(key=lambda e: e[0])
    present: Counter = Counter()
    start = 0
    best = None
    for index, (time, value) in enumerate(events):
        present[value] += 1
        while time - events[start][0] > DETECTION_WINDOW:
            old = events[start][1]
            present[old] -= 1
            if not present[old]:
                del present[old]
            start += 1
        if len(present) >= needed and (best is None or len(present) > best["count"]):
            best = {"count": len(present), "from": events[start][0], "to": events[index][0], "sample": sorted(present, key=str)[:12]}
    return best


def detections(packets: list[Packet]) -> list[dict]:
    ports, hosts, long_names, bindings = defaultdict(list), defaultdict(list), defaultdict(set), defaultdict(set)
    cleartext: Counter = Counter()
    for p in packets:
        if p.protocol == "TCP" and p.flags & TCP_SYN and not p.flags & TCP_ACK:
            ports[(p.src, p.dst)].append((p.time, p.dport))
        if p.protocol == "ARP" and p.arp_op == 1 and p.src != p.dst:
            hosts[p.src].append((p.time, p.dst))
        if p.protocol == "ICMP" and p.icmp_type == 8:
            hosts[p.src].append((p.time, p.dst))
        if p.protocol == "ARP" and p.src != "0.0.0.0":
            bindings[p.src].add(p.src_mac)
        if p.dns_name and not p.dns_response and max(len(label) for label in p.dns_name.split(".")) >= LONG_LABEL:
            long_names[p.src].add(p.dns_name)
        if p.cleartext:
            client, server = (p.src, p.dst) if p.sport > p.dport else (p.dst, p.src)
            cleartext[(p.cleartext, client, server)] += 1
    found = []
    for (source, target), events in sorted(ports.items()):
        hit = within_window(events, SCAN_PORTS)
        if hit:
            found.append({
                "kind": "port_scan", "level": "alert", "source": source, "target": target, "from": stamp(hit["from"]), "to": stamp(hit["to"]),
                "title": f"{source} tried {hit['count']} ports on {target}",
                "rule": f"At least {SCAN_PORTS} different destination ports receive a SYN from one source within {DETECTION_WINDOW} seconds.",
                "evidence": f"Ports include {', '.join(str(v) for v in hit['sample'])}.",
                "caveat": "Inventory scanners, including this application, look the same. Check whether the source was authorised.",
            })
    for source, events in sorted(hosts.items()):
        hit = within_window(events, SWEEP_HOSTS)
        if hit:
            found.append({
                "kind": "host_sweep", "level": "warning", "source": source, "target": None, "from": stamp(hit["from"]), "to": stamp(hit["to"]),
                "title": f"{source} probed {hit['count']} addresses",
                "rule": f"At least {SWEEP_HOSTS} different addresses receive an ARP request or echo request within {DETECTION_WINDOW} seconds.",
                "evidence": f"Addresses include {', '.join(str(v) for v in hit['sample'])}.",
                "caveat": "Routers and monitoring tools also sweep a subnet.",
            })
    for address, macs in sorted(bindings.items()):
        if len(macs) > 1:
            found.append({
                "kind": "arp_conflict", "level": "alert", "source": address, "target": None, "from": None, "to": None,
                "title": f"{address} was claimed by {len(macs)} hardware addresses",
                "rule": "One IPv4 address appears in ARP with more than one sender MAC.",
                "evidence": ", ".join(sorted(macs)),
                "caveat": "Address reuse, failover pairs and reinstalled machines cause this as well as ARP spoofing.",
            })
    for source, names in sorted(long_names.items()):
        if len(names) >= LONG_NAMES:
            found.append({
                "kind": "dns_long_names", "level": "warning", "source": source, "target": None, "from": None, "to": None,
                "title": f"{source} asked for {len(names)} names with very long labels",
                "rule": f"At least {LONG_NAMES} different DNS questions have a label of {LONG_LABEL} characters or more.",
                "evidence": sorted(names)[0],
                "caveat": "Some security and content delivery services use long labels legitimately.",
            })
    for (marker, client, server), count in sorted(cleartext.items()):
        found.append({
            "kind": "cleartext", "level": "warning", "source": client, "target": server, "from": None, "to": None,
            "title": f"{marker} sent without encryption to {server}",
            "rule": "The payload of a known clear-text login protocol was present.",
            "evidence": f"{count} packets from a session with {client}. The content is not stored.",
            "caveat": "Anyone able to capture this segment can read it.",
        })
    return found


def summarize(packets: list[Packet], truncated: bool) -> dict:
    start, end = packets[0].time, packets[-1].time
    protocols, names, endpoints, conversations, initiators = Counter(), Counter(), {}, {}, {}
    width = max(1.0, (end - start) / TIMELINE_BINS)
    bins = [0] * (int((end - start) / width) + 1)
    for p in packets:
        protocols[p.protocol] += 1
        bins[int((p.time - start) / width)] += 1
        if p.dns_name and not p.dns_response:
            names[p.dns_name] += 1
        if p.src is None:
            continue
        sender = endpoints.setdefault(p.src, {"ip": p.src, "mac": None, "sent": 0, "received": 0, "bytes_sent": 0})
        sender["sent"] += 1
        sender["bytes_sent"] += p.length
        sender["mac"] = sender["mac"] or p.src_mac
        if p.protocol == "ARP":
            continue
        endpoints.setdefault(p.dst, {"ip": p.dst, "mac": None, "sent": 0, "received": 0, "bytes_sent": 0})["received"] += 1
        client, server, port = direction(p, initiators)
        key = (client, server, p.protocol, port)
        flow = conversations.setdefault(key, {"client": client, "server": server, "protocol": p.protocol, "port": port, "packets": 0, "bytes": 0, "syn": 0, "accepted": 0, "refused": 0, "first": p.time, "last": p.time})
        flow["packets"] += 1
        flow["bytes"] += p.length
        flow["last"] = p.time
        if p.protocol == "TCP":
            if p.flags & TCP_SYN:
                flow["accepted" if p.flags & TCP_ACK else "syn"] += 1
            elif p.flags & TCP_RST and p.src == server:
                flow["refused"] += 1
    ordered = sorted(conversations.values(), key=lambda f: (-f["bytes"], f["client"], f["server"], f["port"] or 0))
    for flow in ordered:
        flow["first"], flow["last"] = stamp(flow["first"]), stamp(flow["last"])
    return {
        "packets": len(packets),
        "bytes": sum(p.length for p in packets),
        "start": stamp(start),
        "end": stamp(end),
        "duration": round(end - start, 3),
        "truncated": truncated,
        "protocols": dict(protocols.most_common()),
        "timeline": {"start": start, "bin_seconds": width, "packets": bins},
        "endpoints": sorted(endpoints.values(), key=lambda e: -e["bytes_sent"])[:200],
        "conversation_count": len(ordered),
        "conversations": ordered[:MAX_CONVERSATIONS],
        "dns_names": [{"name": n, "count": c} for n, c in names.most_common(50)],
        "detections": detections(packets),
    }
