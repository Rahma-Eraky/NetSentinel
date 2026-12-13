from collections import defaultdict

from .decode import TCP_ACK, TCP_RST, TCP_SYN, Packet
from .features import FEATURES, WINDOW_SECONDS

CONTEXT_WINDOWS = 6
CONTEXT_FEATURES = {"ports_30s": "destination ports in 30 s", "refused_30s": "attempts not accepted in 30 s"}
FEATURES_V2 = {**FEATURES, **CONTEXT_FEATURES}
WELL_KNOWN = 1024
DHCP_PORTS = {67, 68}
SWEEP_ADDRESSES = 3


def pure_syn(p: Packet) -> bool:
    return p.protocol == "TCP" and bool(p.flags & TCP_SYN) and not p.flags & TCP_ACK


def initiator_of(p: Packet, flows: dict) -> str | None:
    if p.protocol == "ARP":
        return p.src if p.arp_op == 1 else p.dst
    if p.protocol == "ICMP":
        if p.icmp_type == 8:
            return p.src
        return p.dst
    if p.protocol not in ("TCP", "UDP"):
        return None
    source, destination = (p.src, p.sport), (p.dst, p.dport)
    key = (p.protocol, frozenset((source, destination)))
    if pure_syn(p):
        flows[key] = source
    elif key not in flows:
        if p.protocol == "TCP" and p.flags & TCP_SYN:
            flows[key] = destination
        elif p.sport < WELL_KNOWN <= p.dport:
            flows[key] = destination
        else:
            flows[key] = source
    return flows[key][0]


def maintenance_only(group: list[Packet]) -> bool:
    return len({p.dst for p in group}) < SWEEP_ADDRESSES and all(
        p.protocol == "ARP" or (p.protocol == "UDP" and p.dport in DHCP_PORTS) for p in group
    )


def windows(packets: list[Packet], skip_maintenance: bool = True) -> list[dict]:
    if not packets:
        return []
    origin = packets[0].time
    flows: dict = {}
    sent: dict = defaultdict(list)
    accepted: dict = defaultdict(int)
    for p in packets:
        if p.src is None or p.src == "0.0.0.0":
            continue
        owner = initiator_of(p, flows)
        slot = int((p.time - origin) / WINDOW_SECONDS)
        if owner == p.src:
            sent[(p.src, slot)].append(p)
        elif p.protocol == "TCP" and p.flags & TCP_SYN and p.flags & TCP_ACK and not p.flags & TCP_RST:
            accepted[(owner, slot)] += 1
    basic: dict = {}
    for (source, slot), group in sent.items():
        if skip_maintenance and maintenance_only(group):
            continue
        attempts = [p for p in group if pure_syn(p)]
        questions = [p.dns_name for p in group if p.dns_name and not p.dns_response]
        refused = max(0, len(attempts) - accepted[(source, slot)])
        targets = {(p.dst, p.dport) for p in group if p.dport is not None}
        basic[(source, slot)] = targets, refused, {
            "packets": len(group),
            "bytes": sum(p.length for p in group),
            "hosts": len({p.dst for p in group}),
            "ports": len(targets),
            "syn": len(attempts),
            "failed_ratio": round(refused / len(attempts), 3) if attempts else 0.0,
            "mean_size": round(sum(p.length for p in group) / len(group), 1),
            "dns_queries": len(questions),
            "dns_length": round(sum(map(len, questions)) / len(questions), 1) if questions else 0.0,
            "icmp": sum(1 for p in group if p.protocol == "ICMP" and p.icmp_type == 8),
        }
    result = []
    for source, slot in sorted(basic, key=lambda key: (key[1], key[0])):
        recent = [basic[(source, s)] for s in range(slot - CONTEXT_WINDOWS + 1, slot + 1) if (source, s) in basic]
        values = dict(basic[(source, slot)][2])
        values["ports_30s"] = len(set().union(*(targets for targets, _, _ in recent)))
        values["refused_30s"] = sum(refused for _, refused, _ in recent)
        result.append({"source": source, "start": origin + slot * WINDOW_SECONDS, "features": values})
    return result
