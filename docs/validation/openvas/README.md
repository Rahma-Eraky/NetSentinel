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

## Why the overlap is so small

| | OpenVAS, this report | NetSentinel, scan 3 |
|---|---|---|
| Method | Runs tests against the services: login attempts with default or weak credentials, TLS settings, web application checks, backdoor checks | Reads service banners with Nmap and matches product and version against NVD; a few non-intrusive rules |
| Coverage | Includes web applications such as TWiki and phpMyAdmin, DistCC and Java RMI | Server products that announce a product and version |
| What a CVE means | A test reported it, with a stated detection quality | The announced version falls in an affected range, or might |
| What this file holds | 73 of 724 results: detection quality 70 or higher | All findings of the scan |

Of the 110 CVEs that only OpenVAS reported, one appears among the NVD records NetSentinel fetched (CVE-1999-0678) and was not matched. NetSentinel never looked for the rest: they concern behaviour, configuration or applications that a banner does not reveal.

The 112 CVEs that only NetSentinel reported are version matches, 54 of them already graded Possible. Distributions often fix a flaw without changing the advertised version, so some are likely false. Their absence from a filtered report does not show they are wrong, and nothing here shows they are right.

## What this comparison cannot show

**It does not show that either scanner is more accurate.** That needs a verified list of the flaws actually present on the target, and none was built: no finding from either tool was confirmed by hand or by exploitation. The export is filtered, the scans were a day apart, their port coverage differed and only one target was scanned. The one shared CVE is agreement between two methods on one point, not a score.
