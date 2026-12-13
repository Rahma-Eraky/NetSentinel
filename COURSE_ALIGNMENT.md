# Course alignment

Materials available: Lectures 1 to 4, Labs 1 to 3, Assignment 3, Tasks 1 to 3, question bank chapters 1 to 3. Lectures 5 to 10 were not available, so anything mapped to them rests on the course outline and official documentation, not on lecture content.

## Directly from the course materials

| Outcome or topic | Source | Where in NetSentinel |
|---|---|---|
| a1 Devices and topologies | Lecture 1 | Chart roles, stated as observed or inferred |
| a2 Layers and protocols | Lecture 1 | Discovery methods at link, network and transport layers |
| a3 IPv4, CIDR, private ranges | Lecture 1 | Scope validation |
| a4 CIA triad, risk vocabulary | Lecture 2 | CIA impact per finding, priority score |
| a5 Attack surface | Lecture 2 | Open port counts before and after |
| a6 Reconnaissance and footprinting | Lecture 3 | Per-device evidence record |
| b1 Handshake | Lecture 1, 4 | Port state with the reason Nmap recorded |
| b2 Classify and judge risk | Lecture 2 | Severity, grade and priority shown separately |
| b3 Active information gathering | Lecture 3 | Every method listed with what it got back |
| c1 Authorisation, Law 175 of 2018 | Lectures 2 to 4, Lab 2 | Scope registry, confirmations, activity log |
| ICMP against ARP | Lab 3 | Discovery methods view |
| Version disclosure | Lab 2 | Disclosure finding |
| Uncertainty in scanning | Lecture 4 | Grades, not observed, unmatched services |
| Network map as hypothesis | Lecture 4 | Solid, dashed and hatched encoding |
| Activity log | Lab 2 | Markdown export |

Passive OSINT from Lecture 3 (DNS, WHOIS, certificates) is deliberately not implemented. It concerns public targets, and NetSentinel only works on private lab ranges.

## Beyond the course materials

| Topic | Basis |
|---|---|
| CVE, CVSS, CPE matching | NVD API 2.0 documentation, FIRST CVSS specification |
| Exploited-in-the-wild flag | CISA KEV, through the NVD record |
| Priority score weights | NetSentinel's own rubric, not a standard |
| Nmap `-sn` behaviour | Nmap reference guide |
| Change detection, reporting | Own design |

## A correction to raise

Lab 3 treats `nmap -sn` as a ping sweep. On local Ethernet, privileged `nmap -sn` uses ARP unless `--send-ip` is given. Unprivileged, it tries TCP 80 and 443.

## Not yet covered

Graph metrics such as centrality. Traffic analysis, anomaly detection and OpenVAS comparison are implemented from the lecture outline and public documentation, because lectures 5 to 10 were not available; check them against those lectures when you have them.
