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

- The chart shows one broadcast segment. It is not a physical topology.
- Beyond roughly 40 devices the ring becomes large. Use search, filters or the table.
- The JavaScript bundle is about 730 KB and the monospace fonts about 2 MB, acceptable for a local application.

## Traffic analysis and anomaly detection

- Measured once on one lab capture (`docs/evaluation/`). The Isolation Forest caught 19% of anomalous windows, less than either simpler detector. These numbers do not predict performance elsewhere.
- **Feature defect, not corrected:** a host that sends any request of its own, such as a DHCP renewal, has all its traffic windowed, replies included. This mixes server replies into the baseline. A correction is written but untested (`docs/evaluation/v2/`).
- The Isolation Forest threshold is the 99th percentile of a small baseline, so a few rare windows can set it. On development data its recall ranged from 0.00 to 0.44 across random seeds with one candidate.
- A feature that never varies in the baseline is never used by the forest.
- No detector caught the ping bursts. The slow scan was caught only by the distance detector.
- The traffic rules report one port scan per source and target, taken from the busiest minute.
- IPv6 packets are counted but not decoded. Fragments after the first and TCP streams are not reassembled.
- Import is limited to 50 MB and 500,000 packets.
- Activity present in the baseline is learned as normal.
- Conversations seen in captures are not drawn on the chart.

## Imported reports

- Checked against one genuine Greenbone export. Other versions or report formats may differ.
- A filtered export holds only some results. The interface says so, but cannot show what was left out.
- Comparison is by host and CVE, so two tools naming different CVEs for one weakness appear as disagreement.

## Not implemented

Live capture from inside the application.
