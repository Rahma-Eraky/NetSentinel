# NetSentinel

Network visualisation and vulnerability detection for an authorised lab: discover devices, chart what was observed, enumerate services, match versions against NVD, compare with OpenVAS, analyse captured traffic, track changes and write reports.

Built for the Network Visualization and Vulnerability Detection course. Use it only on machines you own or have written permission to test.

**Live demonstration: https://rahma-eraky.github.io/NetSentinel/**

The demonstration is read-only. It shows recorded and synthetic data and cannot scan anything. Real scanning runs only in the local version, installed as described below.

![Network chart of the demonstration lab](docs/screenshots/network.png)

## Features

| Feature | What it does |
|---|---|
| Network visualisation | Chart, table and discovery-method views of the devices in an authorised scope |
| Device details | Discovery evidence, ports, services, findings and history per device |
| Vulnerability findings | Severity, evidence grade and priority score, with evidence, CVE and remediation |
| OpenVAS comparison | CVEs reported by both tools and by only one of them, from an imported report |
| Changes and comparison | Alerts between scans and before-and-after comparison |
| Traffic analysis | pcap import, fixed detection rules, replay of the recorded capture |
| Machine learning | Unusual-traffic detection against a baseline, with its measured accuracy |
| Reports and log | PDF and JSON export, activity log with Markdown export |

| | |
|---|---|
| ![Findings](docs/screenshots/findings.png) | ![OpenVAS comparison](docs/screenshots/openvas.png) |
| ![Traffic replay](docs/screenshots/traffic.png) | ![Report](docs/screenshots/reports.png) |

## Online and local

| Capability | Online | Local |
|---|---|---|
| Browse the network, devices, findings, changes and comparisons | Yes | Yes |
| OpenVAS comparison and traffic replay | Yes, recorded | Yes |
| Machine-learning results | Yes, computed in advance | Yes, computed on demand |
| PDF, JSON, Markdown and XML downloads | Yes, generated in advance | Yes |
| Device name, importance and reviewed marks | Kept until the tab is reloaded | Saved |
| Register a scope and scan a network | No | Yes |
| Import or delete captures and OpenVAS reports | No | Yes |
| Recording your actions in the activity log | No | Yes |

## Architecture

The local application is a React interface served by a FastAPI backend bound to the loopback address, with SQLite storage and a restricted scanning engine. See `ARCHITECTURE.md`.

The online demonstration is a static copy of the same interface. `scripts/export_hosted.py` asks the real backend for every answer and stores them in `frontend/hosted/`. The browser reads those files, so there is no server, database or scanning endpoint to attack. The **Demo** workspace holds a fictional network. The **Recorded lab** workspace holds scans, captures and an OpenVAS report of one deliberately vulnerable Metasploitable2 virtual machine on an isolated host-only network, recorded on 2026-12-13.

## Current state

Scanning and traffic analysis were checked on 2026-12-13 against one lab target (`docs/validation/`, `docs/evaluation/`). The anomaly detectors were measured twice; the Isolation Forest was the weakest of the three both times. OpenVAS report comparison was checked on one genuine Greenbone export (`docs/validation/openvas/`). `PROJECT_STATUS.md` lists what is verified and what is not, and `KNOWN_LIMITATIONS.md` what the results cannot show.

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

## Local installation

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

Import a pcap or pcapng file in the Traffic view. The measured accuracy of the detectors, and how it was measured, is in `docs/evaluation/`.

To repeat the measurement with a VirtualBox target that has one host-only adapter, start it, keep other machines off, and run:

```bash
backend/.venv/bin/python scripts/run_lab_capture.py <target> --folder data/lab-new
backend/.venv/bin/python scripts/evaluate_anomaly.py data/lab-new/baseline.pcap data/lab-new/test.pcap data/lab-new/labels.json --output data/lab-new/evaluation
```

The first command turns on the VM's adapter trace, sends ordinary requests and then scans and bursts to that one host for about 35 minutes, and turns the trace off again. It needs no root. Run it only against a lab machine you are authorised to test.
## Reading the results

- [Reading the results](docs/READING_THE_RESULTS.md): short notes on what the results do and do not show.

## Publishing the demonstration

```bash
uv run --project backend python scripts/export_hosted.py
cd frontend && npm run build:hosted && npx playwright test -c playwright.hosted.config.ts
```

The first command reads `data/netsentinel.db` through a temporary copy and stops if the output holds a local path or token. Review `frontend/hosted/` before committing it. A push to `main` publishes it through GitHub Pages (`.github/workflows/pages.yml`). `vercel.json` builds the same site on Vercel.

## Limitations of the demonstration

- Results are a snapshot. Nothing updates until it is exported and published again.
- Exported reports do not include names or importance changed in the browser.
- GitHub Pages sends no custom security headers, so the content policy is set in the page itself.

## Data sources

This product uses data from the NVD API but is not endorsed or certified by the NVD.

