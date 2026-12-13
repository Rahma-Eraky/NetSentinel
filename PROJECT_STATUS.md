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
| Anomaly detectors, measured twice | `docs/evaluation/results.md`, `docs/evaluation/v2/holdout.md` |

Automated tests on this date: 187 backend, 24 frontend, 31 browser, all passing.

The interface was redesigned after the validation run. The redesign changed `frontend/` only. Screenshots are in `docs/redesign/` (`original`, `navy`, `charcoal`, and the present version in `final/`, with before and after pairs and short recordings), and the screenshots under `docs/validation/` and `docs/evaluation/` show the earlier interface.

All validation paths without a folder are under `docs/validation/2026-12-13/`.

## Measured detector results

Two captures on one lab target, each with its protocol committed beforehand. F1 / false positive rate, means over 10 seeds for the forest.

| Detector | First capture | Second capture | Second capture, revised features |
|---|---|---|---|
| Isolation Forest | 0.32 / 0.00 | 0.29 / 0.09 | 0.35 / 0.02 |
| Distance from baseline | 0.68 / 0.00 | 0.77 / 0.00 | 0.70 / 0.00 |
| Fixed limits | 0.40 / 0.00 | 0.56 / 0.00 | 0.56 / 0.00 |

The revised features helped the forest and weakened the distance detector, so the application keeps the original ones (`docs/evaluation/v2/ANALYSIS.md`). The forest ranked last every time. Recall figures are in the result files.

## Tested automatically only

New-device, port and version change alerts, scan cancellation, the privileged helper (never installed or run as root), pcapng input.

## Not built

Live capture from inside the application, conversations drawn on the chart, graph metrics, multi-segment topology.

## Open defects

1. Replies of a host that also sends requests are windowed as if it were a client. A correction was tested and not adopted.
2. The traffic rules merge several port scans between the same pair into one detection.

## To do before submission

1. Rehearse `DEMO_GUIDE.md` once.
2. Keep a copy of `data/`, which holds the real scans, captures and imported report.
3. Check `COURSE_ALIGNMENT.md` against lectures 5 to 10 if you can get them.
