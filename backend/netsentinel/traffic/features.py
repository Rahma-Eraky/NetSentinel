from collections import defaultdict

from .decode import TCP_ACK, TCP_RST, TCP_SYN, Packet

WINDOW_SECONDS = 5.0
FEATURES = {
    "packets": "packets sent",
    "bytes": "bytes sent",
    "hosts": "destination addresses",
    "ports": "destination ports",
    "syn": "connection attempts",
    "failed_ratio": "share of attempts not accepted",
    "mean_size": "mean packet size",
    "dns_queries": "DNS questions",
    "dns_length": "mean DNS name length",
    "icmp": "echo requests",
}
RATIOS = {"failed_ratio"}


def initiates(p: Packet) -> bool:
    if p.protocol == "TCP":
        return bool(p.flags & TCP_SYN) and not p.flags & TCP_ACK
    if p.protocol == "UDP":
        return p.sport > p.dport
    if p.protocol == "ICMP":
        return p.icmp_type == 8
    return p.protocol == "ARP" and p.arp_op == 1


def windows(packets: list[Packet]) -> list[dict]:
    if not packets:
        return []
    origin = packets[0].time
    clients = {p.src for p in packets if p.src and p.src != "0.0.0.0" and p.protocol in ("TCP", "UDP", "ICMP") and initiates(p)}
    sent: dict = defaultdict(list)
    accepted: dict = defaultdict(int)
    for p in packets:
        slot = int((p.time - origin) / WINDOW_SECONDS)
        if p.src in clients:
            sent[(p.src, slot)].append(p)
        if p.dst in clients and p.protocol == "TCP" and p.flags & TCP_SYN and p.flags & TCP_ACK and not p.flags & TCP_RST:
            accepted[(p.dst, slot)] += 1
    result = []
    for (source, slot), group in sorted(sent.items(), key=lambda item: (item[0][1], item[0][0])):
        syn = sum(1 for p in group if p.protocol == "TCP" and p.flags & TCP_SYN and not p.flags & TCP_ACK)
        questions = [p.dns_name for p in group if p.dns_name and not p.dns_response]
        values = {
            "packets": len(group),
            "bytes": sum(p.length for p in group),
            "hosts": len({p.dst for p in group}),
            "ports": len({(p.dst, p.dport) for p in group if p.dport is not None and initiates(p)}),
            "syn": syn,
            "failed_ratio": round(max(0, syn - accepted[(source, slot)]) / syn, 3) if syn else 0.0,
            "mean_size": round(sum(p.length for p in group) / len(group), 1),
            "dns_queries": len(questions),
            "dns_length": round(sum(map(len, questions)) / len(questions), 1) if questions else 0.0,
            "icmp": sum(1 for p in group if p.protocol == "ICMP" and p.icmp_type == 8),
        }
        result.append({"source": source, "start": origin + slot * WINDOW_SECONDS, "features": values})
    return result
