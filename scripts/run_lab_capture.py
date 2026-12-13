#!/usr/bin/env python3
import argparse
import io
import json
import re
import socket
import struct
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from scapy.utils import RawPcapReader

MARKER = b"netsentinel-sync "
log_lines: list[str] = []


def log(message: str) -> None:
    line = f"{datetime.now(timezone.utc).isoformat(timespec='seconds')} {message}"
    log_lines.append(line)
    print(line, flush=True)


def vbox(*arguments: str) -> str:
    return subprocess.run(["VBoxManage", *arguments], capture_output=True, text=True, check=True, timeout=60).stdout


def machine(name: str) -> dict:
    pairs = (line.split("=", 1) for line in vbox("showvminfo", name, "--machinereadable").splitlines() if "=" in line)
    return {key.strip('"'): value.strip('"') for key, value in pairs}


def trace_state(name: str) -> str:
    return next(re.search(r"Trace: [^,]*\)", line).group(0) for line in vbox("showvminfo", name).splitlines() if line.startswith("NIC 1:"))


def verify(name: str, interface: str, other: str) -> None:
    info = machine(name)
    adapters = {k: v for k, v in info.items() if re.fullmatch(r"nic\d", k) and v != "none"}
    if info["VMState"] != "running" or adapters != {"nic1": "hostonly"} or info.get("hostonlyadapter1") != interface:
        raise SystemExit(f"{name} is not running with exactly one host-only adapter on {interface}: {adapters}")
    if machine(other)["VMState"] != "poweroff":
        raise SystemExit(f"{other} is not powered off.")
    running = re.findall(r'"([^"]+)"', vbox("list", "runningvms"))
    if running != [name]:
        raise SystemExit(f"Other machines are running: {running}")


def wait_for(target: str, interface: str, limit: float = 60) -> float:
    start, answered = time.monotonic(), 0
    while time.monotonic() - start < limit:
        reply = subprocess.run(["ping", "-n", "-c", "1", "-W", "1", "-I", interface, target], capture_output=True, check=False)
        answered = answered + 1 if reply.returncode == 0 else 0
        if answered == 5:
            return time.monotonic() - start
        time.sleep(0.5)
    raise SystemExit(f"{target} did not answer steadily within {limit:.0f} s of changing the adapter setting.")


def marker(target: str) -> None:
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as link:
        for _ in range(3):
            link.sendto(MARKER + f"{time.time():.6f}".encode(), (target, 9))
            time.sleep(0.2)


def records(path: Path) -> list[tuple[float, int, bytes]]:
    reader = RawPcapReader(io.BytesIO(path.read_bytes()))
    return [(m.sec + m.usec / (1e9 if reader.nano else 1e6), m.wirelen, data) for data, m in reader]


def write(path: Path, rows: list[tuple[float, int, bytes]]) -> None:
    parts = [struct.pack("<IHHiIII", 0xA1B2C3D4, 2, 4, 0, 0, 262144, 1)]
    for stamp, wire, data in rows:
        seconds, micro = divmod(round(stamp * 1_000_000), 1_000_000)
        parts.append(struct.pack("<IIII", seconds, micro, len(data), wire) + data)
    path.write_bytes(b"".join(parts))


def align_and_split(raw: Path, labels: dict, folder: Path) -> dict:
    rows = records(raw)
    offsets = []
    for stamp, _, data in rows:
        found = data.find(MARKER)
        if found >= 0 and data[12:14] == b"\x08\x00" and data[23] == 17:
            offsets.append(float(data[found + len(MARKER) :].split(b"\x00")[0].decode()) - stamp)
    if not offsets or max(offsets) - min(offsets) > 0.5:
        raise SystemExit(f"Capture clock could not be aligned reliably: {offsets}")
    offset = sorted(offsets)[len(offsets) // 2]
    rows = [(s + offset, w, d) for s, w, d in rows if MARKER not in d]
    baseline = next(p for p in labels["phases"] if p["label"] == "baseline")
    end = labels["phases"][-1]["end"]
    write(folder / "baseline.pcap", [r for r in rows if baseline["start"] <= r[0] < baseline["end"]])
    write(folder / "test.pcap", [r for r in rows if baseline["end"] <= r[0] < end + 2])
    return {"markers": len(offsets), "clock_offset_seconds": offset, "offset_spread_seconds": max(offsets) - min(offsets), "frames": len(rows)}


def main() -> int:
    parser = argparse.ArgumentParser(description="Trace one VM's adapter while generating labelled lab traffic, then restore the setting.")
    parser.add_argument("target")
    parser.add_argument("--vm", default="Metasploitable2")
    parser.add_argument("--must-be-off", default="kali-linux-2026.2-virtualbox-amd64")
    parser.add_argument("--interface", default="vboxnet0")
    parser.add_argument("--folder", type=Path, required=True)
    parser.add_argument("--baseline-minutes", type=float, default=12)
    parser.add_argument("--gap-seconds", type=float, default=45)
    parser.add_argument("--rounds", type=int, default=3)
    parser.add_argument("--seed", type=int, default=7)
    parser.add_argument("--holdout", action="store_true")
    args = parser.parse_args()
    folder = args.folder.resolve()
    folder.mkdir(parents=True, exist_ok=True)
    raw, labels = folder / "raw.pcap", folder / "labels.json"
    if raw.exists():
        raise SystemExit(f"{raw} already exists. Choose an empty folder.")
    verify(args.vm, args.interface, args.must_be_off)
    before = trace_state(args.vm)
    log(f"Isolation verified. Original adapter setting: {before}")
    if not before.startswith("Trace: off"):
        raise SystemExit("Tracing is already on. Not changing someone else's setting.")
    code = 1
    try:
        vbox("controlvm", args.vm, "nictracefile1", str(raw))
        vbox("controlvm", args.vm, "nictrace1", "on")
        log(f"Tracing enabled: {trace_state(args.vm).replace(str(Path.home()), '~')}")
        log(f"Target answering again after {wait_for(args.target, args.interface):.0f} s")
        marker(args.target)
        code = subprocess.run(
            [sys.executable, str(ROOT / "scripts" / "lab_traffic.py"), args.target, "--interface", args.interface, "--output", str(labels), "--capture", str(raw),
             "--baseline-minutes", str(args.baseline_minutes), "--gap-seconds", str(args.gap_seconds), "--rounds", str(args.rounds), "--seed", str(args.seed), *(["--holdout"] if args.holdout else [])],
            timeout=(args.baseline_minutes + args.rounds * 18) * 60 + 300, check=False,
        ).returncode
        log(f"Traffic generator finished with exit code {code}")
        marker(args.target)
        time.sleep(2)
    finally:
        for arguments in (("nictrace1", "off"), ("nictracefile1", "")):
            try:
                vbox("controlvm", args.vm, *arguments)
            except subprocess.CalledProcessError as error:
                log(f"Could not restore {arguments[0]}: {error.stderr.strip()}")
        log(f"Restored adapter setting: {trace_state(args.vm).replace(str(Path.home()), '~')}")
        log(f"Target answering after restore, {wait_for(args.target, args.interface):.0f} s")
        (folder / "run.log").write_text("\n".join(log_lines) + "\n")
    if code:
        return code
    summary = align_and_split(raw, json.loads(labels.read_text()), folder)
    log(f"Capture aligned and split: {summary}")
    (folder / "run.log").write_text("\n".join(log_lines) + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
