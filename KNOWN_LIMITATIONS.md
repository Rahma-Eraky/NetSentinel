# Known limitations

## Validation

- Live validation covers one target (Metasploitable2) from one sensor, without privileges. See `docs/validation/2026-12-13/`. OS fingerprinting, UDP, the privileged helper, multi-host discovery and change detection between two real network states have not been run live.
- The Standard profile covers Nmap's 1000 most common TCP ports. On this target it missed tcp/3632, 6697 and 8787 and three high RPC ports, which an independent all-port scan found. Use the Full profile for complete TCP coverage.
- A version match comes from the service banner. Distribution backports are not visible, so CVE findings on the Ubuntu packages of this target need checking before anyone acts on them.
- UnrealIRCd and Samba gave no usable version, so no CVE lookup was possible for them, although both are known weak on this image.
- The privileged helper has never run with privileges.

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
- MAC addresses can be spoofed, so asset identity is not proof of physical identity.

## Interface

- The chart shows one broadcast segment. It is not a physical topology.
- Beyond roughly 40 devices the ring becomes large. Use search, filters or the table.
- The JavaScript bundle is about 730 KB and the monospace fonts about 2 MB, acceptable for a local application.

## Not implemented

Traffic and PCAP analysis, anomaly detection, OpenVAS report import, live capture.
