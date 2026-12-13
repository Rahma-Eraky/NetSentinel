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
| Intelligence | `intel/` | CPE handling, NVD client |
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

## Interface

The chart encodes certainty: solid spokes for reachability observed by the sensor, a dashed ring for the inferred shared segment, hatching for devices that were not enumerated or not observed. No link between two other hosts is ever drawn. In the default arrangement devices are spaced evenly, clockwise by address. The table view carries the same information for keyboard and screen reader use.

## Decisions that differ from the first plan

| Decision | Reason |
|---|---|
| Progress by one-second polling, not server-sent events | Browser event streams cannot send the token header, and polling is enough for one job |
| Browser tests live in `frontend/e2e` | Node resolves their dependencies from the frontend package |
| Scapy not yet added | It is only needed for capture analysis |
