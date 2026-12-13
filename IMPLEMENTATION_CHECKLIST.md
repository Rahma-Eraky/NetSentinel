# Implementation checklist

`Built` means code exists. `Tested` means automated or simulated tests pass. `Lab` means validated against real machines. A phase is complete only when its acceptance criteria in `PROJECT_PLAN.md` are met.

| Phase | Item | Built | Tested | Lab |
|---|---|---|---|---|
| 1 | Scope registry, preflight, audit, token and host checks | yes | yes | yes, 2026-12-13 |
| 1 | Design system and workspace | yes | yes | n/a |
| 2 | ICMP, TCP, ARP discovery and comparison | yes | simulated | yes, one target |
| 2 | Nmap profiles, runner, parser, progress, cancel | yes | yes, real Nmap XML | Discovery and Standard; cancel and other profiles not |
| 2 | Privileged helper and installer | yes | unprivileged only | **no** |
| 3 | Chart, inspector, table, search, filters, keyboard | yes | yes, demo data | no |
| 4 | Snapshots, comparison, alerts, timeline | yes | yes | one case: target stopped |
| 5 | NVD client, cache, matching, grades, KEV | yes | yes, one real API fetch | no |
| 5 | Priority score and remediation | yes | yes | n/a |
| 6 | PDF and JSON reports | yes | yes | no |
| 6 | Demo mode | yes | yes | n/a |
| 7 | Offline PCAP and pcapng analysis, traffic rules, inventory links | yes | yes | yes, lab capture 2026-12-13 |
| 7 | Observed conversations drawn on the chart | no | | |
| 8 | Isolation Forest, two simpler detectors, explanations | yes | yes | yes, one feature defect open, correction tested and not adopted |
| 8 | Evaluation on labelled lab traffic | yes | yes | done twice, `docs/evaluation/` |
| 8 | OpenVAS XML import and CVE comparison | yes | yes | yes, one genuine export, `docs/validation/openvas/` |
| 9 | Documentation | yes | | |
| 9 | Clean setup on a fresh clone, same machine | yes | yes, cached packages | n/a |
| 9 | Live lab validation | yes | | one target, see `docs/validation/` |
| 9 | Demo rehearsal | no | | |

Phase status: 1, 2, 3 and 6 meet their criteria; Phase 2 was checked against one live target on 2026-12-13. Phase 4 has been checked live for one kind of change. Phase 5 meets its automated criterion.

Phase 7 meets its criterion except observed edges on the chart. Phase 8 has measured results, which are weak for the Isolation Forest. Not done: bounded live capture from inside the application.
