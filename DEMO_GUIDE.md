# Demonstration guide

About eight minutes. Steps 1 to 6 use demo data and send nothing.

| Step | Do | Say |
|---|---|---|
| 1 | Start with `./scripts/start.sh`, open the printed link | Loopback only, token protected |
| 2 | Live, register `8.8.8.0/24` | It is refused and logged. Scope is enforced by code, not by a promise |
| 3 | Demo, Scan 1, chart | Solid means observed, dashed means inferred, hatched means unknown |
| 4 | Discovery methods | `.41` answered ARP only. Silence on ICMP is not absence |
| 5 | Findings, `vsftpd` | Severity is CVSS. Priority also weighs evidence. Version match is not proof |
| 6 | Scan 2, then Changes, then Compare 1 against 3 | New device, opened port, reduced exposure. Apache CVEs are not rechecked because hiding a version fixes nothing |
| 7 | Report, download PDF | Scope, method, evidence, limitations |
| 8 | Traffic, Synthetic incident | Say first that the capture is synthetic. Rules state their threshold. Only headers and counts are kept |
| 9 | Traffic, Unusual activity | The model learned from the baseline. Point out the address sweep it misses and the simpler detector catches |
| 10 | Log | Every refusal and export is recorded |

## Optional live part

Scan the lab, stop Apache on the target (`sudo systemctl stop apache2`), scan again, show the single change, then start it again.

## Questions to expect

| Question | Answer |
|---|---|
| Is this just an Nmap wrapper? | Nmap supplies port data. Scope policy, three-method discovery, certainty model, graded matching, change detection and risk ranking are NetSentinel's |
| Why not draw switches? | Nothing observed them |
| Why can't you confirm a CVE? | Confirming needs exploitation or an authenticated check, neither of which the tool does |
| Why is a critical CVE ranked below Telnet? | Priority is CVSS times evidence strength. Telnet was observed directly |
| Where does it fail? | Read `KNOWN_LIMITATIONS.md` |
