#!/usr/bin/env python3
import argparse
import ipaddress
import json
import random
import shutil
import socket
import struct
import subprocess
import sys
import time
from pathlib import Path


def check_target(target: str, interface: str) -> str:
    address = ipaddress.IPv4Address(target)
    if not any(address in ipaddress.IPv4Network(n) for n in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")):
        raise SystemExit(f"{target} is not a private address.")
    route = json.loads(subprocess.run(["ip", "-json", "route", "get", target], capture_output=True, text=True, check=True).stdout)[0]
    if route.get("dev") != interface or "gateway" in route:
        raise SystemExit(f"{target} is not directly reached through {interface}. Refusing.")
    return route["prefsrc"]


def exchange(target: str, port: int, payloads: list[bytes]) -> None:
    try:
        with socket.create_connection((target, port), timeout=3) as link:
            link.settimeout(2)
            if not payloads or not payloads[0].startswith(b"GET"):
                link.recv(2048)
            for payload in payloads:
                link.sendall(payload)
                link.recv(4096)
    except OSError:
        pass


def resolve(target: str, name: str) -> None:
    question = b"".join(bytes((len(p),)) + p.encode() for p in name.split(".")) + b"\0\0\1\0\1"
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as link:
        link.settimeout(1)
        link.sendto(struct.pack("!HHHHHH", random.getrandbits(16), 0x0100, 1, 0, 0, 0) + question, (target, 53))
        try:
            link.recv(2048)
        except OSError:
            pass


def ping(target: str, interface: str, count: int, interval: float = 1.0) -> None:
    subprocess.run(["ping", "-n", "-c", str(count), "-i", str(interval), "-W", "1", "-I", interface, target], capture_output=True, check=False)


def normal(target: str, interface: str, duration: float) -> None:
    end = time.time() + duration
    web = ["/", "/mutillidae/", "/dvwa/", "/phpMyAdmin/", "/twiki/", "/test/"]
    names = ["localhost", "www.localhost", "files.localhost", "metasploitable.localdomain"]
    while time.time() < end:
        action = random.choices(["web", "dns", "ssh", "ftp", "mail", "ping"], weights=[8, 5, 2, 1, 1, 2])[0]
        if action == "web":
            for _ in range(random.randint(1, 4)):
                exchange(target, 80, [f"GET {random.choice(web)} HTTP/1.0\r\nHost: {target}\r\n\r\n".encode()])
                time.sleep(random.uniform(0.05, 0.4))
        elif action == "dns":
            resolve(target, random.choice(names))
        elif action == "ssh":
            exchange(target, 22, [b"SSH-2.0-LabClient\r\n"])
        elif action == "ftp":
            exchange(target, 21, [b"SYST\r\n", b"QUIT\r\n"])
        elif action == "mail":
            exchange(target, 25, [b"EHLO lab.local\r\n", b"QUIT\r\n"])
        else:
            ping(target, interface, random.randint(1, 3))
        time.sleep(random.expovariate(1 / 1.8))


def nmap(target: str, interface: str, *arguments: str) -> None:
    subprocess.run(["nmap", "-Pn", "-n", "-e", interface, *arguments, target], capture_output=True, check=True, timeout=300)


def attack(kind: str, target: str, interface: str) -> None:
    if kind == "port_scan":
        nmap(target, interface, "-sT", "--top-ports", "300", "--max-rate", "100")
    elif kind == "slow_scan":
        nmap(target, interface, "-sT", "--top-ports", "40", "--scan-delay", "1s")
    elif kind == "connection_burst":
        for _ in range(250):
            exchange(target, 80, [b"GET / HTTP/1.0\r\n\r\n"])
            time.sleep(0.02)
    elif kind == "dns_burst":
        for _ in range(250):
            label = "".join(random.choice("abcdefghijklmnopqrstuvwxyz0123456789") for _ in range(48))
            resolve(target, f"{label}.sync.localhost")
            time.sleep(0.04)
    elif kind == "ping_burst":
        ping(target, interface, 120, 0.2)


def busy(target: str, interface: str, duration: float) -> None:
    end = time.time() + duration
    pages = ["/", "/mutillidae/", "/dvwa/", "/phpMyAdmin/", "/twiki/"]
    while time.time() < end:
        for _ in range(random.randint(10, 25)):
            exchange(target, 80, [f"GET {random.choice(pages)} HTTP/1.0\r\nHost: {target}\r\n\r\n".encode()])
            time.sleep(random.uniform(0.05, 0.15))
        for name in ("localhost", "www.localhost", "files.localhost", "metasploitable.localdomain"):
            resolve(target, name)
        time.sleep(random.uniform(1, 4))


def variant(kind: str, target: str, interface: str) -> None:
    if kind == "port_scan_variant":
        nmap(target, interface, "-sT", "--top-ports", "150", "--max-rate", "40")
    elif kind == "slow_scan_variant":
        nmap(target, interface, "-sT", "--top-ports", "25", "--scan-delay", "2s")
    elif kind == "service_probe":
        for index in range(150):
            exchange(target, (21, 22, 23, 25, 80)[index % 5], [] if index % 5 != 4 else [b"GET / HTTP/1.0\r\n\r\n"])
            time.sleep(0.05)
    elif kind == "dns_burst_variant":
        for _ in range(200):
            label = "".join(random.choice("abcdefghijklmnopqrstuvwxyz0123456789") for _ in range(30))
            resolve(target, f"{label}.sync.localhost")
            time.sleep(0.07)
    elif kind == "ping_burst_variant":
        ping(target, interface, 200, 0.1)


VARIANTS = ("port_scan_variant", "slow_scan_variant", "service_probe", "dns_burst_variant", "ping_burst_variant")


def healthy(target: str, interface: str, watched: Path) -> str | None:
    if subprocess.run(["ping", "-n", "-c", "2", "-W", "2", "-I", interface, target], capture_output=True, check=False).returncode:
        return "the target stopped answering"
    available = next(int(l.split()[1]) for l in Path("/proc/meminfo").read_text().splitlines() if l.startswith("MemAvailable:"))
    if available < 1_500_000:
        return f"host memory is low: {available // 1024} MB available"
    if shutil.disk_usage(watched.parent).free < 3_000_000_000:
        return "host disk space is low"
    if watched.is_file() and watched.stat().st_size > 200_000_000:
        return "the capture file passed 200 MB"
    return None


ATTACKS = ("port_scan", "slow_scan", "connection_burst", "dns_burst", "ping_burst")


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate labelled traffic towards one authorised lab host while a capture runs.")
    parser.add_argument("target")
    parser.add_argument("--interface", default="vboxnet0")
    parser.add_argument("--baseline-minutes", type=float, default=12)
    parser.add_argument("--gap-seconds", type=float, default=45)
    parser.add_argument("--rounds", type=int, default=3)
    parser.add_argument("--seed", type=int, default=7)
    parser.add_argument("--holdout", action="store_true", help="add attack variants and busy normal traffic for an independent test")
    parser.add_argument("--output", type=Path, required=True, help="where to write the phase labels")
    parser.add_argument("--capture", type=Path, help="capture file to watch for size")
    args = parser.parse_args()
    sensor = check_target(args.target, args.interface)
    random.seed(args.seed)
    phases = []

    def phase(label: str, action) -> None:
        problem = healthy(args.target, args.interface, args.capture or args.output)
        if problem:
            raise SystemExit(f"Stopping: {problem}.")
        start = time.time()
        print(f"{time.strftime('%H:%M:%S')} {label}", flush=True)
        action()
        phases.append({"label": label, "start": start, "end": time.time()})
        args.output.write_text(json.dumps({"actor": sensor, "target": args.target, "seed": args.seed, "phases": phases}, indent=1))

    phase("baseline", lambda: normal(args.target, args.interface, args.baseline_minutes * 60))
    for _ in range(args.rounds):
        kinds = ATTACKS + (VARIANTS if args.holdout else ())
        if args.holdout:
            phase("normal_busy", lambda: busy(args.target, args.interface, args.gap_seconds))
            time.sleep(6)
        for kind in random.sample(kinds, len(kinds)):
            phase("normal", lambda: normal(args.target, args.interface, args.gap_seconds))
            time.sleep(6)
            send = variant if kind in VARIANTS else attack
            phase(kind, lambda: send(kind, args.target, args.interface))
            time.sleep(6)
    phase("normal", lambda: normal(args.target, args.interface, args.gap_seconds))
    return 0


if __name__ == "__main__":
    sys.exit(main())
