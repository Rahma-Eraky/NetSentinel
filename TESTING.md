# Testing

```bash
cd backend && uv run pytest
cd frontend && npm test
cd frontend && npm run build && npm run e2e
```

## Results on 2026-12-13

| Suite | Count | Result |
|---|---|---|
| Backend, pytest | 187 | pass |
| Frontend, Vitest | 24 | pass |
| Browser, Playwright in system Chrome | 31 | pass |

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
| Capture decoding, rules, detectors | Automated and live | Synthetic captures in tests; two labelled lab captures, `docs/evaluation/` |
| OpenVAS import | Automated and live | Hand-written XML in tests; one genuine export, `docs/validation/openvas/` |
| Accessibility and layout | Automated | axe WCAG 2.1 A and AA rules, sideways scrolling and console errors, demo and empty live workspace, desktop and phone. Automated rules catch only part of accessibility; no screen reader was tried |
| Parsers | Mutation run | 2,500 damaged inputs each for PCAP, PCAPNG, OpenVAS and Nmap XML: each was read or refused with the parser's own error, none took over 0.02 s. Run once, not part of the suite |
| Live lab | One target, 2026-12-13 | Discovery, Standard profile, CVE lookup, reports |

## Live lab validation

Done, recorded in `docs/validation/2026-12-13/` and `docs/evaluation/`: isolation check, discovery by ARP, ICMP and TCP, Standard profile against a separate Nmap run, one change-detection case, capture import and the detector measurement.

Still required:

1. A host with ICMP blocked is found by ARP only.
2. Stopping one service produces exactly one `port_closed` event.
3. Cancel during a full scan leaves no `nmap` process.
4. If the helper is installed: SYN, OS and UDP profiles run and the helper refuses an out-of-scope address.

## Hosted demonstration

```bash
cd frontend && npm run build:hosted && npx playwright test -c playwright.hosted.config.ts
```

Ten browser tests serve the static build under `/NetSentinel/`. Set `HOSTED_URL` to run them against the published address.
