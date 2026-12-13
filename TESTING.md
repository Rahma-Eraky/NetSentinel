# Testing

```bash
cd backend && uv run pytest
cd frontend && npm test
cd frontend && npm run build && npm run e2e
```

## Results on 2026-12-13

| Suite | Count | Result |
|---|---|---|
| Backend, pytest | 143 | pass |
| Frontend, Vitest | 12 | pass |
| Browser, Playwright in system Chrome | 11 | pass |

All three suites also passed on a fresh clone, with dependencies installed from local caches.

## What kind of evidence each area has

| Area | Kind | Notes |
|---|---|---|
| Scope, input validation, injection refusal | Automated | Pure logic |
| Preflight | Simulated | Fake interface and route data |
| Discovery orchestration | Simulated | Fake probe results |
| TCP probe | Automated, loopback | Real sockets on 127.0.0.1 |
| Ping parsing | Simulated, plus one manual loopback ping | |
| ARP from neighbour table | Simulated | |
| Nmap command, time limit, cancel | Automated | Real processes, stand-in program |
| Nmap XML parsing | Simulated | **Hand-written XML in Nmap's format. No real Nmap output has been parsed** |
| Scan engine, changes, findings | Integration, simulated network | |
| NVD client | Automated with a mock transport, plus one real fetch | The real API was queried once to record demo data |
| Helper | Automated, unprivileged | Never installed or run as root |
| API, reports, persistence | Integration | PDF text checked with `pdftotext` |
| Interface | Component tests and browser tests on demo data | Screenshots reviewed by eye |
| **Live lab** | **None yet** | |

## Live lab validation still required

1. `scripts/check_lab.py` reports every adapter isolated.
2. Discovery finds the same hosts as `sudo arp-scan --interface=vboxnet0 192.168.56.0/24`.
3. A host with ICMP blocked is found by ARP only.
4. Standard profile ports and versions match a manual `nmap -sT -sV` run against the same host. Save that XML as a fixture and add a parser test for it.
5. Stopping a service produces exactly one `port_closed` event.
6. Cancel during a full scan leaves no `nmap` process.
7. If the helper is installed: SYN, OS and UDP profiles run and the helper refuses an out-of-scope address.

Record date, commands and outcome here when done.
