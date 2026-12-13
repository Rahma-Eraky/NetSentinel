# OpenVAS import, checked on a genuine report

The report is a Greenbone XML export of a scan of the same Metasploitable2 VM, taken on 2026-12-12 for another course project. It was read in place and imported into the live workspace. It is not copied into this repository. SHA-256 `4225251b54a70d202274430a5dbc0cdd3695de7d0f47ed1fe6c99ee275970ec2`.

## Compatibility

73 results and 111 distinct CVEs were read. An independent extraction with a different XML library gives the same CVE set.

The genuine export exposed two faults in the first version, both fixed with tests:

- Greenbone nests `result` elements inside detection details. 23 of them were counted as results and reported as ignored.
- The export is filtered, 73 of 724 results at detection quality 70 or higher. The interface did not say so.

## Comparison with NetSentinel scan 3

See `comparison.txt` and `disagreement.txt`.

| | CVEs |
|---|---|
| Reported by both | 1 (vsftpd backdoor, CVE-2011-2523) |
| OpenVAS only | 110 |
| NetSentinel only | 112 |

The overlap is small because the tools look at different things. OpenVAS tested behaviour and configuration: default and brute-forced logins, TLS settings, web applications such as TWiki and phpMyAdmin, DistCC, Java RMI. NetSentinel does none of that. It matches the version banners of server products against NVD. Of the 110 CVEs it did not report, one appears in the records it fetched (CVE-1999-0678) and was not matched.

The 112 NetSentinel-only CVEs are unconfirmed version matches, 54 of them already graded Possible. Their absence from a filtered report does not show they are wrong, and nothing here shows they are right. Treat them as leads to verify.

The two scans were a day apart, and OpenVAS scanned more ports.
