# Project status, 2026-12-13

## Verified on the lab

| Feature | Evidence |
|---|---|
| Scope enforcement, preflight, activity log | `docs/validation/2026-12-13/01-isolation.txt`, `app/activity-log.md` |
| ARP, ICMP and TCP discovery | `app/scan-discovery.json`, `nmap-discovery.txt` |
| Standard profile ports, services, versions | `02-comparison.txt`: no differences from a separate Nmap run |
| CVE matching against the live NVD API | `app/scan-standard.json`; grading checked and corrected |
| PDF and JSON reports, stored scanner XML | `app/report.pdf`, `report.json`, `nmap-scan-3.xml` |
| Change detection, one case | `change/events.json`: target stopped, "not observed" |
| OpenVAS import and comparison | `docs/validation/openvas/`, a genuine Greenbone export of the same VM |
| Accessibility, layout and console errors in every view, desktop and phone | `frontend/e2e/quality.spec.ts` (axe, WCAG 2.1 A and AA rules) |
| Capture import and traffic rules | `docs/evaluation/app-import.txt`, `screens/` |
| Anomaly detectors, measured | `docs/evaluation/results.md`, `ANALYSIS.md` |

Automated tests on this date: 187 backend, 17 frontend, 22 browser, all passing.

All validation paths without a folder are under `docs/validation/2026-12-13/`.

## Measured detector results

197 labelled windows, 52 anomalous, one controlled capture.

| Detector | Precision | Recall | F1 | False positive rate |
|---|---|---|---|---|
| Isolation Forest | 1.00 | 0.19 (0.17 to 0.19 over 10 seeds) | 0.32 | 0.00 |
| Distance from baseline | 1.00 | 0.52 | 0.68 | 0.00 |
| Fixed limits | 1.00 | 0.25 | 0.40 | 0.00 |

The protocol was committed before the capture (`docs/evaluation/PROTOCOL.md`).

## Tested automatically only

New-device, port and version change alerts, scan cancellation, the privileged helper (never installed or run as root), pcapng input.

## Not built

Live capture from inside the application, conversations drawn on the chart, graph metrics, multi-segment topology.

## Open defects

1. Replies of a host that also sends requests are windowed as if it were a client, which weakens the anomaly baseline (`docs/evaluation/ANALYSIS.md`). A corrected extractor exists (`features_v2.py`) and its test is fixed in advance (`docs/evaluation/v2/PROTOCOL.md`), but it has **not** been tested on a new capture. The application still uses the original features. On development data it shows no reliable gain (`docs/evaluation/v2/DEVELOPMENT.md`).
2. The traffic rules merge several port scans between the same pair into one detection.

## To do before submission

1. Decide whether to run the holdout capture. Without it, present the improved extractor as untested.
2. Rehearse `DEMO_GUIDE.md` once.
3. Keep a copy of `data/`, which holds the real scans, captures and imported report.
4. Check `COURSE_ALIGNMENT.md` against lectures 5 to 10 if you can get them.
