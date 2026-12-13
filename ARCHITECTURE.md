# Architecture

```
React interface  --HTTP, loopback only, session token-->  FastAPI
                                                           |
              scope policy -> job manager -> scan engine --+--> SQLite (live)
                                  |                              SQLite (demo)
        +-------------------------+---------------------+
        |               |                |              |
   native probes   Nmap (argument    privileged      NVD client
   ping, connect,  list, no shell)   helper (sudo,   cache, limiter
   neighbour table                   optional)
```

## Layers

| Layer | Path under `backend/netsentinel` | Responsibility |
|---|---|---|
| Presentation | `api/`, `frontend/` | Validation, authentication, views |
| Policy | `scope/`, `security.py` | What may be scanned and who may ask |
| Scanning | `scanning/`, `privileged/` | Probes, Nmap, XML parsing |
| Analysis | `analysis/` | Matching, checks, risk, change detection, roles |
| Intelligence | `intel/` | CPE handling, NVD client, OpenVAS report parsing |
| Traffic | `traffic/` | Capture decoding, rules, window features, anomaly detectors, evaluation, synthetic captures |
| Persistence | `db.py`, `models.py` | SQLAlchemy and SQLite |
| Reporting | `reporting/` | One report model, JSON and PDF output |
| Orchestration | `engine.py`, `jobs.py`, `views.py` | Scan pipeline, one job at a time, read models |

## Scan pipeline

1. Re-check scope and network state (`preflight`). Nothing is sent if any check fails.
2. ICMP echo, TCP connect to seven common ports, then ARP resolution read from the kernel neighbour table. Each method is stored separately.
3. Assets are matched by MAC address first, then by IP address among assets whose MAC is not present elsewhere in the scan.
4. Nmap runs once per discovered host with a fixed argument list and time limits.
5. Exposure rules and NVD matching produce findings with a grade, evidence and score.
6. The result is compared with the previous state of each address and, per protocol, the last enumeration of each device.

Only completed scans are shown, compared or reported.

## Data

`Scope`, `Scan`, `Asset`, `HostObservation`, `PortObservation`, `Finding`, `Event`, `AuditEntry`, `CacheEntry`. An `Asset` persists across scans. A `HostObservation` is what one scan saw.

Demo mode uses its own database file. Its records are generated from `demo/scenarios.py` and passed through the same analysis code, using NVD records fetched once and stored in `demo/nvd_recorded.json` (trimmed to the highest scoring applicable CVEs per product).

## Traffic analysis

An uploaded capture is decoded in memory. Scapy frames the records; headers are read by NetSentinel. Only metadata is stored: addresses, ports, flags, counts, DNS question names and the fact that a clear-text login command appeared. Packets and payloads are discarded.

Rules (port scan, host sweep, ARP conflict, long DNS labels, clear-text logins) are deterministic and state their threshold.

For anomaly detection, traffic from each initiating host is cut into five-second windows with ten features. An Isolation Forest is fitted on the windows of a baseline capture and its threshold is the 99th percentile of the baseline scores. Two simpler detectors run beside it so the model can be judged against something: the largest robust distance from the baseline median, and fixed limits. The explanation shown is the features furthest from the baseline median. It describes the window, not the inside of the forest.

## Imported reports

OpenVAS results are stored apart from findings, restricted to hosts inside the scope, and compared by host and CVE. They never change a score or a change alert.

## Interface

The chart encodes certainty: solid spokes for reachability observed by the sensor, a dashed ring for the inferred shared segment, hatching for devices that were not enumerated or not observed. No link between two other hosts is ever drawn. In the default arrangement devices are spaced evenly, clockwise by address. The table view carries the same information for keyboard and screen reader use.

| Part | Where |
|---|---|
| Colour, type and shared classes | `frontend/src/index.css` |
| Logo | `frontend/src/components/Logo.tsx`, static copy in `frontend/public/mark.svg` |
| Dropdown (keyboard operable listbox) | `frontend/src/design/select.tsx` |
| Donut and bars, area-accurate overlap circles | `frontend/src/design/charts.tsx`, `design/venn.ts` |
| Drawer, popover, collapsible section, toast, counters and transitions | `frontend/src/design/motion.tsx` |
| Page header, figures and tabs | `frontend/src/design/layout.tsx` |
| Sidebar and scan progress | `frontend/src/components/Shell.tsx` |
| Topology, drawn as SVG | `frontend/src/graph/Topology.tsx`, positions in `graph/chart.ts` |
| Scan history menu | `frontend/src/views/ScanHistory.tsx` |
| Packet timeline | `frontend/src/views/TrafficTimeline.tsx` |
| Capture replay and conversation map | `frontend/src/views/Playback.tsx`, `views/replay.ts` |

Motion uses the Motion library and CSS. The waves around the sensor and the dots on observed links are decoration: every dot moves at the same speed whatever was measured, the legend says so, and a button pauses them. The radar sweep appears only while a scan is running. All of it is off when the system asks for reduced motion.

The replay uses only what the capture analysis already stores: packets per time bin, and the first and last packet of each conversation. A line stays lit between those two moments, which does not mean packets flowed continuously. It is labelled as a recorded capture.

Severity has one colour set everywhere. Violet is used for the statistical detectors only. Counts shown as "not checked" or "none read" mean the scan did not examine ports, which is different from zero.

## Decisions that differ from the first plan

| Decision | Reason |
|---|---|
| Progress by one-second polling, not server-sent events | Browser event streams cannot send the token header, and polling is enough for one job |
| Browser tests live in `frontend/e2e` | Node resolves their dependencies from the frontend package |
| No live capture inside the application | Capturing needs privileges. Import a file taken with tcpdump or Wireshark |
