# NetSentinel

A workstation for authorised assessment of a small lab network: discover devices, chart what was observed, enumerate services, match versions against NVD, track changes and write reports.

Built for the Network Visualization and Vulnerability Detection course. Use it only on machines you own or have written permission to test.

## Current state

Scanning was validated on 2026-12-13 against one live target (`docs/validation/2026-12-13/`). Offline traffic analysis, anomaly detection and OpenVAS report comparison pass their automated tests on synthetic and hand-written input and have not yet been run on real captures or exports. See `IMPLEMENTATION_CHECKLIST.md` and `KNOWN_LIMITATIONS.md`.

## Requirements

| Need | Version used | Purpose |
|---|---|---|
| Linux with `ip` and `ping` | Ubuntu 26.04 | Discovery |
| Python | 3.14 (3.12 or newer) | Backend |
| uv | 0.13 | Python environment |
| Node and npm | 24, 11 | Building the interface |
| Nmap | any 7.x | Port and service enumeration, optional for discovery |
| Google Chrome | system install | Browser tests only |
| VirtualBox | 7.2 | The lab |

## Setup

```bash
cd backend && uv sync
cd ../frontend && PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm ci && npm run build
cd .. && ./scripts/start.sh
```

The terminal prints a link such as `http://127.0.0.1:8765/#token=...`. Open that exact link. Choose **Demo** to explore without any network traffic.

Optional: copy `.env.example` to `.env` and add your own `NVD_API_KEY` (raises the NVD limit from 5 to 50 requests per 30 seconds).

## Running a lab assessment

1. Install Nmap: `sudo apt install nmap`.
2. Check isolation: `python3 scripts/check_lab.py`. Disable every adapter it marks as not isolated, in VirtualBox.
3. Start the lab VMs on the host-only network.
4. In the Live workspace register the scope, for example `192.168.56.0/24` on `vboxnet0`.
5. Choose **New scan**, read the pre-scan checks, confirm, and type the CIDR.

## Privileged helper (optional)

ARP, ICMP and TCP connect discovery and `-sV` enumeration need no privileges. SYN scan, UDP scan and OS detection do. `scripts/install_helper.sh 192.168.56.0/24 vboxnet0` installs a restricted root helper after showing what it will change. Read `SECURITY.md` first. Remove it with `scripts/uninstall_helper.sh`.

## Documents

`PROJECT_PLAN.md`, `ARCHITECTURE.md`, `COURSE_ALIGNMENT.md`, `IMPLEMENTATION_CHECKLIST.md`, `SECURITY.md`, `TESTING.md`, `DEMO_GUIDE.md`, `KNOWN_LIMITATIONS.md`

## Traffic analysis and evaluation

Import a pcap or pcapng file in the Traffic view. To measure the anomaly detectors on your own lab, capture on the host-only interface while the generator runs, then score the result:

```bash
sudo timeout 1800 tcpdump -i vboxnet0 -s 160 -Z "$USER" -w "$PWD/data/lab.pcap" host <target>
python3 scripts/lab_traffic.py <target> --output data/lab-labels.json
backend/.venv/bin/python scripts/evaluate_anomaly.py data/lab.pcap data/lab-labels.json --output docs/evaluation
```

The generator sends ordinary requests and then scans and bursts at that one host. Run it only against a lab machine you are authorised to test.
