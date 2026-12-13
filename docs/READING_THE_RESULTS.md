# Reading the results

Notes that used to sit inside the application. Each one says whether it comes from the course materials or from outside technical documentation.

## Scope and law

### Scope comes before the first packet

The same scan is lawful testing or an offence depending only on written authorisation. NetSentinel refuses anything outside a registered private range on an allowed interface. In Egypt, Law 175 of 2018 covers unauthorised access.

Source (course materials): Lecture 2 and Lab 2.

## Discovery

### Silence is not absence

No reply can mean down, filtered or slow. A device that stops answering is reported as not observed, never as removed.

Source (course materials): Lectures 3 and 4.

### Compare discovery methods

ICMP can be dropped by a host firewall. TCP connect only proves a host that accepts or refuses a port. ARP must be answered by any host that uses the local network, but it never crosses a router.

Source (course materials): Lab 3.

### Open, closed and filtered are inferences

A SYN-ACK suggests something is listening, a reset suggests nothing is, and no answer suggests a filter. Each port shows the reason Nmap recorded.

Source (course materials): Lecture 4.

### What nmap -sn really sends

On a local Ethernet segment, privileged nmap -sn uses ARP unless --send-ip is given. Without privileges it tries TCP ports 80 and 443. It is not only an ICMP ping sweep, which is why NetSentinel runs and records each method itself.

Source (outside documentation): Nmap reference guide, Host Discovery.

### A network map is a hypothesis

Solid lines are things this sensor observed. The dashed ring is an inference from addressing: switches, cables and traffic between other hosts were never seen.

Source (course materials): Lecture 4.

## Findings

### Version matching is not exploitation

A matching version number means the software may be affected. Distributions often backport fixes without changing the upstream number, so package versions are graded Possible.

Source (outside documentation): NVD and distribution security tracker practice.

### CPE names and NVD coverage

CVEs are matched to software through CPE names. Since April 2026 NIST enriches only prioritised CVEs, so some have no product data and cannot be matched.

Source (outside documentation): NIST NVD documentation.

### Severity is not priority

CVSS describes how bad a flaw can be in general. The priority score also weighs how strong the evidence is, whether CISA lists active exploitation and how much the device matters to you.

Source (outside documentation): FIRST CVSS specification and NetSentinel's own rubric.

### Reduce the attack surface

Every service that does not need to be reachable is one a scanner should never see. Close it, rescan and compare to show the change.

Source (course materials): Lectures 2 and 4.

### Two tools, two kinds of evidence

OpenVAS tests behaviour, version matching reads banners. Where they agree the case is stronger; where they differ, look before acting.

Source (course materials): Course outline: OpenVAS and Nessus.

## Traffic and models

### A rule you can read, a model you must measure

A port scan rule says exactly what it counts. A model only says a window looks unlike the baseline, so it is judged on labelled traffic against simpler detectors.

Source (outside documentation): scikit-learn Isolation Forest documentation.
