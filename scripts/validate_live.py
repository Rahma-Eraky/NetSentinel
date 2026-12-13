#!/usr/bin/env python3
import argparse
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main() -> int:
    parser = argparse.ArgumentParser(description="Scan one authorised lab host through a running NetSentinel and save the results.")
    parser.add_argument("address")
    parser.add_argument("--interface", default="vboxnet0")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--profile", action="append", dest="profiles", default=None)
    parser.add_argument("--authorization", required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    token = (ROOT / "data" / "token").read_text().strip()
    cidr = f"{args.address}/32"

    def call(path: str, body=None, raw=False):
        request = urllib.request.Request(
            f"http://127.0.0.1:{args.port}/api{path}",
            data=json.dumps(body).encode() if body is not None else None,
            headers={"X-NetSentinel-Token": token, "Content-Type": "application/json"},
        )
        with urllib.request.urlopen(request, timeout=120) as response:
            data = response.read()
        return data if raw else json.loads(data)

    args.output.mkdir(parents=True, exist_ok=True)
    scope = next((s for s in call("/live/scopes") if s["cidr"] == cidr), None)
    scope = scope or call("/live/scopes", {"name": f"Lab target {args.address}", "cidr": cidr, "interface": args.interface, "authorization_note": args.authorization})
    preflight = call(f"/live/scopes/{scope['id']}/preflight")
    (args.output / "preflight.json").write_text(json.dumps(preflight, indent=1))
    if not preflight["ready"]:
        print(json.dumps(preflight, indent=1))
        return 1
    for profile in args.profiles or ["discovery", "standard"]:
        started = call(
            "/live/scans",
            {"scope_id": scope["id"], "profile": profile, "targets": [args.address], "confirm_cidr": cidr, "authorized": True, "isolation_confirmed": True, "lookup_cves": profile != "discovery"},
        )
        while True:
            detail = call(f"/live/scans/{started['id']}")
            if detail["scan"]["status"] not in ("queued", "running"):
                break
            time.sleep(2)
        scan = detail["scan"]
        print(f"scan {scan['id']} {profile}: {scan['status']} in {scan['duration_seconds']} s, {scan['host_count']} host, {scan['finding_count']} findings, error={scan['error']}")
        (args.output / f"scan-{profile}.json").write_text(json.dumps(detail, indent=1))
        if scan["status"] != "completed":
            return 1
        if profile != "discovery":
            (args.output / "report.json").write_bytes(call(f"/live/scans/{scan['id']}/report.json", raw=True))
            (args.output / "report.pdf").write_bytes(call(f"/live/scans/{scan['id']}/report.pdf", raw=True))
    (args.output / "activity-log.md").write_bytes(call("/live/audit.md", raw=True))
    return 0


if __name__ == "__main__":
    sys.exit(main())
