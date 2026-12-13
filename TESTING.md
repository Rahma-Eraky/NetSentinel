# Testing

```bash
cd backend && uv run pytest
cd frontend && npm test
cd frontend && npm run build && npm run e2e
```

## Results on 2026-12-13

| Suite | Count | Result |
|---|---|---|
| Backend, pytest | 182 | pass |
| Frontend, Vitest | 15 | pass |
| Browser, Playwright in system Chrome | 14 | pass |

All three suites also passed on a fresh clone, with dependencies installed from local caches.

Live lab validation against one target is recorded in `docs/validation/2026-12-13/`.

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
| Nmap XML parsing | Automated and live | Hand-written XML plus Nmap 7.98 output captured from Metasploitable2 |
| Scan engine, changes, findings | Integration, simulated network | |
| NVD client | Automated with a mock transport, plus one real fetch | The real API was queried once to record demo data |
| Helper | Automated, unprivileged | Never installed or run as root |
| API, reports, persistence | Integration | PDF text checked with `pdftotext` |
| Interface | Component tests and browser tests on demo data | Screenshots reviewed by eye |
| Capture decoding, rules, detectors | Automated and live | Synthetic captures in tests; one labelled lab capture, `docs/evaluation/` |
| OpenVAS import | Automated, hand-written XML | No real export yet |
| Live lab | One target, 2026-12-13 | Discovery, Standard profile, CVE lookup, reports |

## Live lab validation

Done, recorded in `docs/validation/2026-12-13/` and `docs/evaluation/`: isolation check, discovery by ARP, ICMP and TCP, Standard profile against a separate Nmap run, one change-detection case, capture import and the detector measurement.

Still required:

1. A host with ICMP blocked is found by ARP only.
2. Stopping one service produces exactly one `port_closed` event.
3. Cancel during a full scan leaves no `nmap` process.
4. An OpenVAS report exported from a real scan imports correctly.
5. If the helper is installed: SYN, OS and UDP profiles run and the helper refuses an out-of-scope address.
