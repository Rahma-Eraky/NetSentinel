# Known limitations

## Validation

- Live validation covers one target (Metasploitable2) from one sensor, without privileges. See `docs/validation/2026-12-13/`.
- Not run live: OS fingerprinting, UDP, the Full profile, the privileged helper, scan cancellation, and discovery of several hosts at once.
- Change detection has one live case: the target stopping. New devices, opened and closed ports and version changes are covered by automated tests and demo data only.
- The Standard profile covers Nmap's 1000 most common TCP ports. On this target it missed tcp/3632, 6697, 8787 and four high RPC ports, which an independent all-port scan found.
- A version match comes from the service banner. Distribution backports are not visible, so CVE findings on the Ubuntu packages of this target need checking before anyone acts on them.
- UnrealIRCd and Samba gave no usable version, so no CVE lookup was possible for them, although both are known weak on this image.

## Discovery

- ARP without privileges relies on the kernel neighbour table. A cached entry that is not freshly confirmed does not count as a reply, but its MAC address is still recorded.
- Discovery takes at least ten seconds because of the ARP settle time.
- A sleeping or rate-limiting host can be missed.
- IPv6 is not supported.
- The scanning machine must be directly on the target segment.

## Enumeration

- Without the helper there is no SYN scan, UDP scan or OS detection.
- A UDP profile snapshot shows only UDP ports and findings. Switching back to TCP keeps TCP change history.
- Operating system CPEs are not matched against NVD.

## Vulnerability matching

- Only services with a concrete version and an application CPE are matched. Others are listed as unchecked.
- NVD enrichment is incomplete since April 2026, so CVEs can be missed.
- Distribution backports make package version matches uncertain. They are graded Possible and may be false positives.
- Vendor names differ between Nmap and NVD. Only a `vsftpd` alias is defined so far.
- CISA KEV status comes from the cached NVD record and can be a day old.
- No finding is verified by exploitation.

## Changes and comparison

- Change detection looks back at most 20 completed scans.
- A finding is counted as resolved only if the later scan could have seen it again. Hiding a version banner therefore leaves its CVEs as not rechecked.
- A comparison does not know which NetSentinel version made each scan. Between live scans 2 and 3 the MySQL version lookup was fixed, so five MySQL findings show as introduced although the target did not change.
- MAC addresses can be spoofed, so asset identity is not proof of physical identity.

## Interface

- The packet timeline uses a logarithmic bar height so quiet periods stay visible. Read exact counts from the tooltip.
- The anomaly score chart has no threshold line, because the service does not report the threshold.
- Figures count up when they appear, so a screenshot taken in the first second can show a smaller number.
- Above about 60 devices the topology drops node glow and, when zoomed out, labels. Zoom in or use the table.
- The waves and moving dots on the topology are decoration, not measured traffic.
- The capture replay keeps a conversation lit from its first to its last packet; the analysis does not store what happened between them. The map draws the 14 largest address pairs.
- The overlap circles show counts of distinct CVEs. With one shared CVE out of over a hundred, the shared area is very small, so select it with the button under the circles.

- The chart shows one broadcast segment. It is not a physical topology.
- Beyond roughly 40 devices the ring becomes large. Use search, filters or the table.
- The JavaScript bundle is about 730 KB and the monospace fonts about 2 MB, acceptable for a local application.

## Traffic analysis and anomaly detection

- Measured on two captures from one lab target (`docs/evaluation/`). The Isolation Forest was the weakest of the three detectors both times. These numbers do not predict performance elsewhere.
- The forest raised no false alarms on the first capture and 9% on the second (3% to 15% by seed), including busy legitimate traffic. Treat its flags as leads.
- A host that sends any request of its own has all its traffic windowed, replies included. A correction lowered the forest's false alarms but weakened the distance detector, so it was not adopted (`docs/evaluation/v2/ANALYSIS.md`).
- The forest's threshold is the 99th percentile of a small baseline, so a few rare windows can set it, and results vary by random seed.
- A feature that never varies in the baseline is never used by the forest.
- Slow scans are caught only in part, and only by the distance detector. Ping bursts of 5 per second went almost unnoticed.
- The traffic rules report one port scan per source and target, taken from the busiest minute.
- IPv6 packets are counted but not decoded. Fragments after the first and TCP streams are not reassembled.
- Import is limited to 50 MB and 500,000 packets.
- Activity present in the baseline is learned as normal.
- Conversations seen in captures are not drawn on the chart.

## Imported reports

- Checked against one genuine Greenbone export. Other versions or report formats may differ.
- A filtered export holds only some results. The interface says so, but cannot show what was left out.
- NetSentinel and OpenVAS shared 1 CVE on the lab target (110 OpenVAS only, 112 NetSentinel only). The methods differ and the export was filtered; this does not show which is more accurate (`docs/validation/openvas/`).
- Comparison is by host and CVE, so two tools naming different CVEs for one weakness appear as disagreement.

## Not implemented

Live capture from inside the application.

## Online demonstration

- The published site is a read-only snapshot. It cannot scan, import or delete, and it records nothing.
- Exported reports online do not include a device name or importance changed in the browser.
