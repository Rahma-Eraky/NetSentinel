# Live validation, 2026-12-13

One authorised target: the Metasploitable2 VM, 192.168.56.102, MAC 08:00:27:e2:65:a0, on the VirtualBox host-only network vboxnet0. Kali was powered off. The application ran without privileges. The privileged helper was not installed.

## Isolation, checked before scanning

`01-isolation.txt`: the VM has one adapter, host-only on vboxnet0; vboxnet0 carries only 192.168.56.0/24 and no default route; the DHCP server offers a subnet mask and no router; the address comes from a lease matching the VM's MAC.

The host has IPv4 forwarding enabled. The guest has no gateway, so it was not changed.

## Results

| Check | Result | Evidence |
|---|---|---|
| Host discovery by ARP, ICMP and TCP | all three replied, MAC matches the VM | `app/scan-discovery.json`, `nmap-discovery.txt`, `neighbour.txt` |
| Ports, service, product, version, scripts against a separate Nmap run | 23 of 23 ports, no differences | `02-comparison.txt`, `nmap-independent-top1000.xml` |
| Parsed result against the XML the scan itself stored | no differences | `app/nmap-scan-3.xml`, SHA-256 in `app/report.json` |
| Reports | PDF and JSON produced | `app/report.pdf`, `app/report.json` |
| Activity log | scans and exports recorded | `app/activity-log.md` |
| Interface | chart, findings, report views, no console errors | `screens/` |

CVE records came from the live NVD API. The findings were checked for how they are graded, not for exploitability: nothing was exploited and no login was attempted beyond Nmap's anonymous FTP check.

`nmap-all-ports.txt` is an extra connect scan of all TCP ports on the same target, run to measure what the Standard profile misses: 30 open ports against 23.

## Faults found and fixed

| Fault | Effect | Fix | Regression test |
|---|---|---|---|
| A single-host scope was refused because the sensor's address was outside it | the target could not be isolated as a scope | preflight checks the sensor's subnet contains the scope | `test_scope.py`, `test_helper.py` |
| `5.0.51a-3ubuntu5` was treated as too vague | MySQL was never looked up | distribution revision is removed before lookup | `test_intel.py`, `test_real_output.py` |
| `8.3.0 - 8.3.7` was graded as an exact version match | 30 PostgreSQL findings overstated | graded "possible" and the range is shown | `test_real_output.py` |
| No warning that other services identify Ubuntu | version matches looked firmer than they are | a "Check before acting" line is added to the evidence | `test_real_output.py` |
| Raw Nmap output was discarded | results could not be rechecked | stored with SHA-256 and downloadable | `test_real_output.py` |

The comparison of the first Standard scan (before these fixes) showed one difference, a product name on tcp/513 that one Nmap run reported and the other did not. Service detection can vary between runs.

## Change detection

After the other experiments the target was scanned (scan 4, one host), stopped, and scanned again (scan 5, none). One notice was raised: "192.168.56.102 was not observed". `change/`.

The VM ignored the ACPI power button, so its state was saved; it was not powered off and nobody logged in to it.

This exposed a fault: with every known device silent, the chart was replaced by an empty state and the hatched "not observed" marks were hidden. Fixed, with a test in `frontend/tests/absent.test.tsx`.

## Reproduce

Start the application, start the VM, find its address, then:

```bash
python3 scripts/validate_live.py <address> --authorization "<why you may scan it>" --output <folder>
nmap -sT -sV -Pn -n --reason -e vboxnet0 --top-ports 1000 --script banner,ftp-anon,http-server-header,smb-security-mode -oX reference.xml <address>
python3 scripts/compare_with_nmap.py reference.xml <folder>/scan-standard.json
```
