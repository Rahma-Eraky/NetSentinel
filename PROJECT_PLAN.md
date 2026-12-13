# NetSentinel: project plan

Status: approved 2026-12-13. Progress is tracked in `IMPLEMENTATION_CHECKLIST.md`; changes to the design are listed in `ARCHITECTURE.md`.
Prepared 2026-12-13.

## 1. Course requirements

### Materials read

Lectures 1 to 4, Labs 1 to 3, Assignment 3, Tasks 1 to 3, and the question bank (chapters 1 to 3).

Lectures 5 to 10 are announced but not in the course folder. Their topics below come from the course outline only and must be rechecked when the slides arrive.

### Concepts and outcomes

| Source | Concepts | Commands | What NetSentinel must show |
|---|---|---|---|
| Lecture 1 | Devices, OSI and TCP/IP, MAC, IP, ports, DNS, CIDR, private ranges, topologies, encapsulation | `ping`, `ip`, Wireshark | Per-device addressing, protocol layers in capture analysis |
| Lecture 2 | CIA triad, asset, threat, vulnerability, exploit, risk, control, attack surface, kill chain, Law 175 of 2018 | `curl -I` | CIA impact on findings, attack surface measure, scope enforcement |
| Lecture 3 | Passive and active reconnaissance, footprinting, detectability, silence is not absence | `whatweb` | Each observation labelled with method and whether it was passive or active |
| Lecture 4 | Port states, TCP handshake, UDP ambiguity, service and OS identification, timing, false results, mapping as a hypothesis, scan detection | `nmap` | Port states with the reason Nmap reported, confidence, recorded gaps, fan-out detection |
| Labs 1 to 3 | Isolation, rules of engagement, activity log, ICMP against ARP discovery | `ip route`, `arp -a`, `arp-scan`, `nmap -sn` | Scope record, exportable activity log, method comparison table |
| Outline, lectures 5 to 10 | Graph analysis, traffic analysis, CVE, CVSS, OWASP, OpenVAS and Nessus, AI detection, integration | | Graph view, PCAP analysis, CVE matching, scanner report import, evaluated anomaly model |

Learning outcomes from the question bank: a1 to a6, b1 to b3, c1. `COURSE_ALIGNMENT.md` will map each one to a feature and a demo step.

### One correction worth raising with your lecturer

Lab 3 describes `nmap -sn` as a ping sweep and compares it with `arp-scan`. On a local Ethernet segment, `sudo nmap -sn` already uses ARP unless `--send-ip` is given, and unprivileged `nmap -sn` sends TCP connection attempts to ports 80 and 443, not ICMP. NetSentinel will therefore run explicit, separately labelled ICMP, ARP and TCP probes and record which one found each host. This is a strong point for the discussion.

## 2. Environment found

| Item | State |
|---|---|
| OS | Ubuntu 26.04.1, 16 threads, 14 GiB RAM, 18 GB free disk (91% used) |
| Python, Node, uv | 3.14.4, 24.17.0, 0.13.9 |
| Chrome, VirtualBox | 156, 7.2.6 |
| Nmap, tshark | Not installed |
| `vboxnet0` | 192.168.56.1/24, DHCP off, currently down |
| Home Wi-Fi | 192.168.1.0/24, must never be scannable |
| Kali VM | Powered off. Adapter 1 host-only, adapter 2 NAT |
| Metasploitable2 VM | Powered off. Host-only only |
| Third VM | Registered but inaccessible |

Lab observations:

- Your Task 1 report shows the Ubuntu target with `10.0.2.15` as well as `192.168.56.103`, so it also has a NAT adapter. Lab 1 asks for isolation.
- Kali is configured with a NAT adapter, although your report shows no default route at that time. Disable it before lab validation.
- The course DeltaNet lists hosts .20, .30, .40 and .41. Your Ubuntu target is at .103. Scope is configured as a CIDR, never as fixed addresses.

## 3. Feasibility

| Feature | Verdict | Constraint |
|---|---|---|
| A. Discovery | Feasible | True ARP and ICMP need raw sockets. See section 7 |
| B. Graph | Feasible | On one Ethernet segment, physical topology cannot be observed. Only reachability and captured conversations are evidence |
| C. Enumeration | Feasible | SYN, UDP and OS detection need privilege |
| D. CVE intelligence | Feasible, with limits | See below |
| E. Change detection | Feasible | A missing host means "not observed", and only comparable scans are compared |
| F. Traffic | Feasible | Offline PCAP first. Headers and metadata only |
| G. Anomaly detection | Feasible as an experiment | Must be compared with a simple rule baseline |
| H. Risk | Feasible | Documented scoring, no hidden weights |
| I. Reports | Feasible | PDF with ReportLab, JSON from the same data model |
| J. Demo mode | Feasible | Separate database file and permanent banner |
| OpenVAS | Do not run it from the app | Feeds need several GB and much setup. Import its XML report instead |

### Limits of vulnerability matching

- Since April 2026 NIST enriches only prioritised CVEs. Many others have no NVD CPE data or NVD CVSS score ([NIST announcement](https://www.nist.gov/news-events/news/2026/04/nist-updates-nvd-operations-address-record-cve-growth)). Matching by CPE will miss some, and the interface and reports must say so. CNA scores are shown, labelled with their source.
- Ubuntu and Debian backport fixes without changing the upstream version, so a version match on a distribution package is only a potential match.
- NVD allows 5 requests per 30 seconds without a key and 50 with one ([NVD developers](https://nvd.nist.gov/developers/start-here)). Responses are cached and requests queued.

Finding grades:

| Grade | Meaning |
|---|---|
| Confirmed | A non-intrusive check observed the weakness itself, for example anonymous FTP login accepted or a version header disclosed |
| Version match | Product and exact version map to a CPE listed as affected. Not verified on the host |
| Possible | Version is incomplete, distribution packaged or ambiguous |

A CVE is only Confirmed if an imported scanner report or a specific safe check supports it. NetSentinel never claims exploitability. CISA KEV membership is shown as "exploited in the wild", which says nothing about this host.

## 4. Scope of delivery

### Core (must be complete and tested)

1. Scope registry, confirmation step, audit log
2. Discovery by ICMP, ARP and TCP with method comparison
3. Nmap enumeration with bounded profiles
4. Topology workspace and device inspector
5. Snapshots, comparison, timeline, alerts
6. NVD matching with cache and grades
7. Risk ranking and remediation text, before and after comparison
8. PDF and JSON reports
9. Demo mode

### Advanced (only after the core passes its tests)

10. PCAP analysis: protocols, volumes, endpoints, rule anomalies, observed edges on the graph
11. Isolation Forest evaluation
12. OpenVAS XML import
13. Bounded live capture on the host-only interface

### Left out

Exploitation, automatic remediation, internet scanning, multiple users, cloud deployment, running OpenVAS.

## 5. Architecture

```
Browser (React)
   | HTTP and server-sent events, 127.0.0.1 only, session token
FastAPI
   |-- api            validation, auth, host header check
   |-- scope          the only path to the scanner
   |-- jobs           one scan at a time, timeouts, cancel
   |-- scanning       nmap argument builder, runner, XML parser
   |-- analysis       diff, matching, risk, traffic, anomaly
   |-- intel          NVD and KEV clients, cache
   |-- reporting      one report model, PDF and JSON writers
   |-- persistence    SQLAlchemy, SQLite
   |
   subprocess with argument list, no shell
   |
nmap (unprivileged)          optional privileged helper (approval needed)
```

```
NetSentinel/
  backend/netsentinel/{api,scope,jobs,scanning,analysis,intel,reporting,persistence}
  backend/tests/{unit,integration,fixtures}
  frontend/src/{workspace,graph,inspector,timeline,findings,reports,design}
  frontend/tests
  e2e
  demo
  docs
  scripts
```

The Markdown deliverables stay at the project root.

Changes to the preferred stack: none replaced. Added: `uv` for reproducible Python setup, `defusedxml` for scanner XML, ReportLab for PDF, server-sent events instead of WebSockets because progress flows one way. Scapy is used to parse captures.

## 6. Visual design direction: the survey chart

A network map is a hypothesis (Lecture 4). The interface borrows from survey cartography, where what was measured and what was assumed are drawn differently. That certainty grammar is the signature element and is used identically in the graph, tables and reports.

| Certainty | Drawn as |
|---|---|
| Observed | Solid line, filled marker |
| Inferred | Dashed line, open marker |
| Unknown or filtered | Hatched fill |

| Token | Value | Use |
|---|---|---|
| Graphite | `#1B1F22` | Chart canvas |
| Slate | `#23282C` | Panels |
| Contour | `#3A4247` | Rules and grid |
| Chalk | `#E4E7E4` | Text |
| Pencil | `#9AA4A8` | Secondary text |
| Teal | `#3FB5AD` | Selection, observed links, focus |
| Critical, high, medium, low | `#E5604D`, `#E08A3C`, `#CDB04A`, `#7FA3B8` | Severity only, always with a letter or ring pattern as well |

Type: Archivo for the interface, Iosevka for addresses, ports, versions and CVE identifiers, both self-hosted. Contrast is verified against WCAG AA during phase 1.

Layout:

```
+--------------------------------------------------------------------+
| Scope 192.168.56.0/24 on vboxnet0     scan state      Run scan     |
+----+---------------------------------------------+-----------------+
| M  |                                             | Inspector       |
| a  |              topology chart                 | .103            |
| p  |        segment drawn as a bounded area      | evidence        |
|    |        sensor marked, legend in corner      | ports           |
| F  |                                             | findings        |
| T  |                                             | history         |
| R  +---------------------------------------------+                 |
|    | timeline: one tick per scan, changes marked, pick two to diff  |
+----+----------------------------------------------------------------+
```

Panels are divided by rules, not floating cards. Text is left aligned. Findings, traffic and reports open as full working views that keep the scope bar. The graph has an equivalent keyboard-navigable table. On narrow screens the inspector becomes a bottom sheet and the table comes first.

The timeline doubles as the comparison control. Motion is limited to showing what changed between two snapshots and respects reduced motion.

## 7. Permissions, dependencies, risks

### Needs your approval

| Action | Why | When |
|---|---|---|
| Install Python and npm packages inside the project folder, download Playwright browsers | Build and test. Network download, roughly 1 GB | Phase 1 |
| `sudo apt install nmap` | Real scanning | Phase 2 |
| Start VMs, disable the NAT adapters | Lab validation | Phase 2 |
| Each real scan of 192.168.56.0/24 | Authorisation | Phase 2 onwards |
| Privileged helper (`sudo` install) | ARP, ICMP, SYN, UDP, OS detection | Phase 2, optional |
| `git init` in this folder | Local history, no remote, no push | Phase 1 |

An NVD API key is optional. You would request it yourself and put it in `.env`.

### Privilege design

| Option | Assessment |
|---|---|
| Run the backend as root | Rejected |
| `setcap` on the Nmap binary | Rejected: any local user could run Nmap scripts with raw socket rights |
| Unprivileged only | Works for TCP connect, service detection, system `ping`, and ARP results read from the kernel neighbour table. No SYN, UDP or OS detection |
| Root-owned helper with a narrow `sudoers` rule | Recommended as an option. It accepts only a profile name and targets, rechecks scope itself and allows no free arguments |

The app works fully in unprivileged mode and shows which capabilities are unavailable.

### Scope enforcement

Targets must be inside a registered scope that is inside private IPv4 space, routed through an allowed interface (`vboxnet0` by default), and no larger than /24. A wider or public range is refused. The home Wi-Fi fails the interface check. Hostnames are resolved once and the address is checked.

### Risks

| Risk | Response |
|---|---|
| Metasploitable2 is deliberately vulnerable | Host-only adapter only, verified before each validation |
| Low disk space | No OpenVAS, clean caches, watch usage |
| Python 3.14 wheel gaps | Pin 3.13 with `uv` if a package fails |
| NVD outage during the demo | Cache, with its age shown |
| Scanner output is hostile input | Escape everything, safe XML parser, size limits |
| Web pages attacking a local API | Loopback bind, token, host and origin checks |
| Weak anomaly results | Report them as measured |

## 8. Phases and acceptance criteria

| Phase | Content | Accepted when |
|---|---|---|
| 1. Foundation | Structure, database, scope, audit, auth, design system, empty workspace | Public, out-of-scope and injection inputs are refused in tests. Screenshots reviewed |
| 2. Discovery and enumeration | Nmap integration, profiles, parser, progress | Fixture tests pass, and a live lab scan matches a manual Nmap run |
| 3. Workspace | Graph, inspector, table, filters, search | Playwright completes select, filter and keyboard paths. Inferred links are visibly distinct |
| 4. Change | Snapshots, diff, alerts, timeline | Stopping a lab service yields exactly the expected events |
| 5. Intelligence and risk | NVD, KEV, grades, ranking, remediation | Recorded responses cover match, no match, ambiguity, failure and rate limit |
| 6. Reports and demo | PDF, JSON, demo scenarios, before and after | Report contents checked by test. Demo data cannot reach the real database |
| 7. Traffic | PCAP parsing, charts, rules, observed edges | Known capture gives known counts, no payload stored |
| 8. Anomaly study | Features, baseline, Isolation Forest, evaluation | Precision, recall and false positives reported for reproducible scenarios, against the rule baseline |
| 9. Hardening and defence | Documents, full test run, rehearsal | Clean setup from the README works. Live and simulated results are listed separately |

Documents are updated in each phase, and `IMPLEMENTATION_CHECKLIST.md` records what was actually verified.

### Risk score

Each finding is ranked by CVSS base score (with source), then adjusted by stated factors: evidence grade, KEV listing and network reachability. Asset importance is set by you. Every score shows its parts. Unenriched or unscored entries are marked unassessed, never zero.

### Anomaly study

Unit of analysis: one source host per time window. Features: distinct destinations, distinct ports, connection rate, SYN without completion ratio, bytes and packets in each direction, protocol mix. Training data: normal lab traffic. Test data: separately captured normal traffic, port scans, host sweeps and unusual transfer volume, with recorded ground truth. Small lab data will not generalise, and the report will say so.

## 9. Demonstration outline

1. Confirm the scope, then show a public address being refused.
2. Discover hosts and compare ARP, ICMP and TCP results.
3. Enumerate Metasploitable2 and read port states with their reasons.
4. Open a finding, show its grade, evidence and references.
5. Close a service on a target, rescan, and show the change and reduced exposure.
6. Analyse a capture of the scan itself and show how a defender detects it.
7. Export the report.

## 10. Decisions needed from you

1. Approve the plan, or say what to change.
2. Submission date, so the advanced phases can be cut if needed.
3. Privileged helper: yes, or unprivileged only.
4. Whether lectures 5 to 10 will be available.
