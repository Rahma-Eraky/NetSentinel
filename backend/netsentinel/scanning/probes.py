import errno
import re
import socket
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor

LIVENESS_PORTS = (22, 80, 135, 139, 443, 445, 3389)
PING_REPLY = re.compile(r"ttl=(\d+).*?time[=<]([\d.]+)")
NEIGHBOUR_SETTLE_SECONDS = 9.0


def icmp_probe(address: str, interface: str) -> dict:
    command = ["ping", "-n", "-c", "1", "-W", "1", "-I", interface, address]
    try:
        result = subprocess.run(command, capture_output=True, text=True, timeout=4, env={"LC_ALL": "C"})
    except subprocess.TimeoutExpired:
        return {"responded": False}
    match = PING_REPLY.search(result.stdout)
    if result.returncode != 0 or not match:
        return {"responded": False}
    return {"responded": True, "ttl": int(match.group(1)), "rtt_ms": float(match.group(2))}


def tcp_probe(address: str, ports: tuple[int, ...] = LIVENESS_PORTS, timeout: float = 0.8) -> dict:
    for port in ports:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            sock.settimeout(timeout)
            code = sock.connect_ex((address, port))
        if code == 0:
            return {"responded": True, "port": port, "reply": "connection accepted"}
        if code == errno.ECONNREFUSED:
            return {"responded": True, "port": port, "reply": "connection refused"}
    return {"responded": False}


def trigger_resolution(addresses: list[str]) -> None:
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        for address in addresses:
            try:
                sock.sendto(b"", (address, 9))
            except OSError:
                continue


def reverse_name(address: str) -> str | None:
    try:
        return socket.gethostbyaddr(address)[0]
    except OSError:
        return None


class NativeProbes:
    def __init__(self, concurrency: int = 32):
        self.concurrency = concurrency

    def _sweep(self, function, addresses, cancelled, progress) -> dict:
        results = {}
        with ThreadPoolExecutor(max_workers=self.concurrency) as pool:
            batches = [addresses[i : i + self.concurrency] for i in range(0, len(addresses), self.concurrency)]
            for batch in batches:
                if cancelled():
                    break
                for address, outcome in zip(batch, pool.map(function, batch)):
                    results[address] = outcome
                progress(len(results) / max(len(addresses), 1))
        return results

    def icmp(self, addresses, interface, cancelled, progress) -> dict:
        return self._sweep(lambda a: icmp_probe(a, interface), addresses, cancelled, progress)

    def tcp(self, addresses, cancelled, progress) -> dict:
        return self._sweep(tcp_probe, addresses, cancelled, progress)

    def arp(self, addresses, interface, network_info, cancelled, progress) -> dict:
        trigger_resolution(addresses)
        steps = 18
        for step in range(steps):
            if cancelled():
                break
            time.sleep(NEIGHBOUR_SETTLE_SECONDS / steps)
            progress((step + 1) / steps)
        wanted = set(addresses)
        results = {}
        for address, (mac, state) in network_info.neighbours(interface).items():
            if address in wanted and state not in ("FAILED", "INCOMPLETE"):
                results[address] = {"responded": state == "REACHABLE", "mac": mac, "state": state}
        return results
