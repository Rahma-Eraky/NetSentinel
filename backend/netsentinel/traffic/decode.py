import io
import ipaddress
import struct
from dataclasses import dataclass

from scapy.utils import RawPcapNgReader, RawPcapReader

ETHERNET, RAW_IP, LINUX_SLL, LINUX_SLL2 = 1, 101, 113, 276
TCP_FIN, TCP_SYN, TCP_RST, TCP_ACK = 0x01, 0x02, 0x04, 0x10
MAX_PACKETS = 500_000
LATEST_TIME = 4_102_444_800


class CaptureError(ValueError):
    pass


@dataclass(slots=True)
class Packet:
    time: float
    length: int
    protocol: str
    src: str | None = None
    dst: str | None = None
    src_mac: str | None = None
    dst_mac: str | None = None
    sport: int | None = None
    dport: int | None = None
    flags: int = 0
    payload: int = 0
    icmp_type: int | None = None
    arp_op: int | None = None
    dns_name: str | None = None
    dns_response: bool = False
    cleartext: str | None = None


def mac(data: bytes) -> str:
    return ":".join(f"{b:02x}" for b in data)


def ipv4(data: bytes) -> str:
    return str(ipaddress.IPv4Address(data))


def dns_question(data: bytes) -> tuple[str | None, bool]:
    if len(data) < 17:
        return None, False
    response = bool(data[2] & 0x80)
    labels, offset = [], 12
    while offset < len(data):
        size = data[offset]
        if size == 0:
            break
        if size > 63 or offset + 1 + size > len(data) or len(labels) > 40:
            return None, response
        labels.append(data[offset + 1 : offset + 1 + size].decode("ascii", "replace"))
        offset += 1 + size
    name = ".".join(labels)[:253]
    return (name.lower() or None), response


def cleartext_marker(sport: int, dport: int, payload: bytes) -> str | None:
    if not payload:
        return None
    if dport == 21 and payload[:5].upper() in (b"USER ", b"PASS "):
        return "FTP login command"
    if 23 in (sport, dport):
        return "Telnet session data"
    if b"\r\nAuthorization: Basic " in payload:
        return "HTTP Basic credentials"
    if dport == 110 and payload[:5].upper() in (b"USER ", b"PASS "):
        return "POP3 login command"
    return None


def transport(packet: Packet, number: int, data: bytes, ip_payload: int) -> None:
    if number == 6 and len(data) >= 20:
        packet.protocol = "TCP"
        packet.sport, packet.dport = struct.unpack("!HH", data[:4])
        offset = (data[12] >> 4) * 4
        packet.flags = data[13]
        packet.payload = max(0, ip_payload - offset)
        packet.cleartext = cleartext_marker(packet.sport, packet.dport, data[offset:])
    elif number == 17 and len(data) >= 8:
        packet.protocol = "UDP"
        packet.sport, packet.dport = struct.unpack("!HH", data[:4])
        packet.payload = max(0, ip_payload - 8)
        if 53 in (packet.sport, packet.dport):
            packet.dns_name, packet.dns_response = dns_question(data[8:])
    elif number == 1 and len(data) >= 4:
        packet.protocol = "ICMP"
        packet.icmp_type = data[0]
    else:
        packet.protocol = f"IP protocol {number}"


def network(packet: Packet, ethertype: int, data: bytes) -> None:
    if ethertype == 0x0806 and len(data) >= 28:
        packet.protocol = "ARP"
        packet.arp_op = struct.unpack("!H", data[6:8])[0]
        packet.src_mac = mac(data[8:14])
        packet.src, packet.dst = ipv4(data[14:18]), ipv4(data[24:28])
    elif ethertype == 0x0800 and len(data) >= 20:
        header = (data[0] & 0x0F) * 4
        total, fragment = struct.unpack("!H", data[2:4])[0], struct.unpack("!H", data[6:8])[0]
        packet.src, packet.dst = ipv4(data[12:16]), ipv4(data[16:20])
        packet.protocol = "IPv4 fragment"
        if header >= 20 and not fragment & 0x1FFF:
            end = total if total >= header else len(data)
            transport(packet, data[9], data[header:end], max(0, end - header))
    elif ethertype == 0x86DD:
        packet.protocol = "IPv6"
    else:
        packet.protocol = "Other"


def decode(time: float, wire_length: int, linktype: int, data: bytes) -> Packet:
    packet = Packet(time, wire_length, "Other")
    if linktype == ETHERNET and len(data) >= 14:
        packet.dst_mac, packet.src_mac = mac(data[0:6]), mac(data[6:12])
        ethertype, offset = struct.unpack("!H", data[12:14])[0], 14
        while ethertype in (0x8100, 0x88A8) and len(data) >= offset + 4:
            ethertype, offset = struct.unpack("!H", data[offset + 2 : offset + 4])[0], offset + 4
        network(packet, ethertype, data[offset:])
    elif linktype == LINUX_SLL and len(data) >= 16:
        packet.src_mac = mac(data[6:12])
        network(packet, struct.unpack("!H", data[14:16])[0], data[16:])
    elif linktype == LINUX_SLL2 and len(data) >= 20:
        packet.src_mac = mac(data[12:18])
        network(packet, struct.unpack("!H", data[0:2])[0], data[20:])
    elif linktype == RAW_IP and data:
        network(packet, 0x0800 if data[0] >> 4 == 4 else 0x86DD, data)
    return packet


def read_capture(content: bytes, limit: int = MAX_PACKETS) -> tuple[list[Packet], bool]:
    try:
        reader = RawPcapReader(io.BytesIO(content))
    except Exception as error:
        raise CaptureError(f"This is not a readable pcap or pcapng file: {error}") from None
    ng = isinstance(reader, RawPcapNgReader)
    packets: list[Packet] = []
    truncated = False
    try:
        for data, meta in reader:
            if len(packets) >= limit:
                truncated = True
                break
            if ng:
                if getattr(meta, "tshigh", None) is None:
                    continue
                time, linktype = ((meta.tshigh << 32) | meta.tslow) / meta.tsresol, meta.linktype
            else:
                time, linktype = meta.sec + meta.usec / (1e9 if reader.nano else 1e6), reader.linktype
            if not 0 <= time <= LATEST_TIME:
                raise ValueError("a packet carries an impossible timestamp")
            packets.append(decode(time, meta.wirelen, linktype, data))
    except Exception as error:
        raise CaptureError(f"The capture is damaged after packet {len(packets)}: {error}") from None
    if not packets:
        raise CaptureError("The capture holds no packets that could be read.")
    packets.sort(key=lambda p: p.time)
    return packets, truncated
