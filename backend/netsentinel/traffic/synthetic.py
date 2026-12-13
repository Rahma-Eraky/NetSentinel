import ipaddress
import random
import struct

CLIENT, SERVER, OTHER = "10.77.0.30", "10.77.0.10", "10.77.0.20"
INTRUDER = "10.77.0.66"
SYN, ACK, RST, PSH = 0x02, 0x10, 0x04, 0x08


def mac_of(address: str) -> bytes:
    return bytes((2, 0, 0, 0, 119, int(address.rsplit(".", 1)[1])))


class Capture:
    def __init__(self, seed: int, start: float):
        self.random = random.Random(seed)
        self.start = start
        self.frames: list[tuple[float, bytes]] = []

    def frame(self, at: float, src_mac: bytes, dst_mac: bytes, ethertype: int, body: bytes) -> None:
        self.frames.append((self.start + at, dst_mac + src_mac + struct.pack("!H", ethertype) + body))

    def ip(self, at: float, src: str, dst: str, protocol: int, body: bytes) -> None:
        header = struct.pack("!BBHHHBBH4s4s", 0x45, 0, 20 + len(body), 1, 0, 64, protocol, 0, ipaddress.IPv4Address(src).packed, ipaddress.IPv4Address(dst).packed)
        self.frame(at, mac_of(src), mac_of(dst), 0x0800, header + body)

    def tcp(self, at: float, src: str, dst: str, sport: int, dport: int, flags: int, payload: bytes = b"") -> None:
        self.ip(at, src, dst, 6, struct.pack("!HHIIBBHHH", sport, dport, 0, 0, 5 << 4, flags, 64240, 0, 0) + payload)

    def udp(self, at: float, src: str, dst: str, sport: int, dport: int, payload: bytes) -> None:
        self.ip(at, src, dst, 17, struct.pack("!HHHH", sport, dport, 8 + len(payload), 0) + payload)

    def echo(self, at: float, src: str, dst: str) -> None:
        self.ip(at, src, dst, 1, struct.pack("!BBHHH", 8, 0, 0, 1, 1) + bytes(32))
        self.ip(at + 0.001, dst, src, 1, struct.pack("!BBHHH", 0, 0, 0, 1, 1) + bytes(32))

    def arp(self, at: float, sender: str, target: str, sender_mac: bytes | None = None) -> None:
        source = sender_mac or mac_of(sender)
        body = struct.pack("!HHBBH6s4s6s4s", 1, 0x0800, 6, 4, 1, source, ipaddress.IPv4Address(sender).packed, bytes(6), ipaddress.IPv4Address(target).packed)
        self.frame(at, source, b"\xff" * 6, 0x0806, body)

    def lookup(self, at: float, src: str, name: str) -> None:
        sport = self.random.randint(30000, 60000)
        question = b"".join(bytes((len(part),)) + part.encode() for part in name.split(".")) + b"\0\0\1\0\1"
        self.udp(at, src, SERVER, sport, 53, struct.pack("!HHHHHH", 7, 0x0100, 1, 0, 0, 0) + question)
        self.udp(at + 0.004, SERVER, src, 53, sport, struct.pack("!HHHHHH", 7, 0x8180, 1, 1, 0, 0) + question + bytes(16))

    def session(self, at: float, src: str, dst: str, port: int, request: bytes, reply: bytes) -> None:
        sport = self.random.randint(30000, 60000)
        self.tcp(at, src, dst, sport, port, SYN)
        self.tcp(at + 0.001, dst, src, port, sport, SYN | ACK)
        self.tcp(at + 0.002, src, dst, sport, port, ACK)
        self.tcp(at + 0.01, src, dst, sport, port, ACK | PSH, request)
        for index in range(0, len(reply), 1400):
            self.tcp(at + 0.02 + index / 1e6, dst, src, port, sport, ACK | PSH, reply[index : index + 1400])
        self.tcp(at + 0.05, src, dst, sport, port, ACK | 0x01)

    def refused(self, at: float, src: str, dst: str, port: int) -> None:
        sport = self.random.randint(30000, 60000)
        self.tcp(at, src, dst, sport, port, SYN)
        self.tcp(at + 0.001, dst, src, port, sport, RST | ACK)

    def normal(self, begin: float, length: float) -> None:
        at = begin
        names = ["files.demo.lab", "web.demo.lab", "desk.demo.lab", "time.demo.lab"]
        while at < begin + length:
            client = self.random.choice([CLIENT, OTHER])
            action = self.random.choices(["web", "dns", "ssh", "ping"], weights=[5, 3, 1, 1])[0]
            if action == "web":
                for extra in range(self.random.randint(1, 4)):
                    self.session(at + extra * 0.2, client, SERVER, 80, b"GET / HTTP/1.1\r\nHost: web.demo.lab\r\n\r\n", bytes(self.random.randint(300, 6000)))
            elif action == "dns":
                self.lookup(at, client, self.random.choice(names))
            elif action == "ssh":
                self.session(at, client, SERVER, 22, bytes(self.random.randint(40, 200)), bytes(self.random.randint(40, 900)))
            else:
                self.echo(at, client, SERVER)
            at += self.random.uniform(0.5, 4.0)

    def to_pcap(self) -> bytes:
        parts = [struct.pack("<IHHiIII", 0xA1B2C3D4, 2, 4, 0, 0, 65535, 1)]
        for time, frame in sorted(self.frames, key=lambda f: f[0]):
            seconds = int(time)
            parts.append(struct.pack("<IIII", seconds, int(round((time - seconds) * 1e6)) % 1_000_000, len(frame), len(frame)) + frame)
        return b"".join(parts)


START = 1_794_000_000.0


def baseline() -> bytes:
    capture = Capture(11, START)
    capture.normal(0, 600)
    return capture.to_pcap()


def incident() -> bytes:
    capture = Capture(23, START + 3600)
    capture.normal(0, 300)
    for target in range(1, 41):
        capture.arp(62 + target * 0.05, INTRUDER, f"10.77.0.{target}")
    for index, port in enumerate(range(20, 220)):
        capture.refused(95 + index * 0.02, INTRUDER, SERVER, port)
    for index in range(60):
        label = "".join(capture.random.choice("abcdefghij0123456789") for _ in range(48))
        capture.lookup(170 + index * 0.1, INTRUDER, f"{label}.sync.demo.lab")
    capture.session(230, CLIENT, SERVER, 21, b"USER demo\r\n", b"331 Password required\r\n")
    capture.arp(250, SERVER, INTRUDER)
    capture.arp(251, SERVER, CLIENT, mac_of(INTRUDER))
    return capture.to_pcap()
