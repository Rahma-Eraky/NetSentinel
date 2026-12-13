# Security

## Scanning limits

| Control | Where |
|---|---|
| Scope must be RFC 1918 space, /24 or smaller | `scope/policy.py`, repeated in the helper |
| Interface allow list, `vboxnet0` by default | `scope/policy.py` |
| Scope must be directly connected, with no default route on the interface | `preflight`, run at request time and again when the job starts |
| Targets must be plain dotted IPv4 addresses inside the scope | `parse_targets` |
| Authorisation and isolation confirmations, and the CIDR typed again | `api/routes.py` |
| One scan at a time, per-host timeout 300 s, maximum 500 packets per second in Nmap | `jobs.py`, `scanning/nmap.py` |
| Refusals and scans recorded in the activity log | `audit.py` |
| No exploitation, no password guessing, no changes to targets | Scripts are limited to `banner`, `ftp-anon`, `http-server-header`, `smb-security-mode` |

The isolation checkbox is a statement by the analyst. NetSentinel cannot see VM adapters from the network. Run `scripts/check_lab.py`.

## Command execution

Every external command is an argument list without a shell. The only values that vary are addresses that passed validation and the configured interface name.

## Web interface

Bound to 127.0.0.1. All API requests need a random token stored in `data/token` (mode 0600). The `Host` header is checked against DNS rebinding and state-changing requests from other origins are refused. A Content Security Policy blocks external resources. Scanner and NVD text is rendered as text, never as HTML.

## Privileged helper

Running the backend as root is refused. `setcap` on Nmap was rejected because any local user could then run Nmap scripts with raw socket rights.

The helper is a standalone root-owned script. It accepts `syn-os` or `udp` and one address, reads a root-owned configuration, re-checks scope and route itself, and replaces itself with a fixed Nmap command in a clean environment.

Residual risk: any process running as your user can ask it to SYN or UDP scan hosts inside the configured scope. Install it only if you need those profiles.

It has been unit tested but never installed or run with privileges.

## Imported files

Captures and reports are untrusted input. Uploads have their own size limits, require a declared length and are accepted only into the live workspace. XML is read with defusedxml, so entity and DTD tricks are refused. Capture payloads are not stored. Importing sends nothing to the network.

## Data sent outside

Only CPE product and version strings, to `services.nvd.nist.gov`, and only when version lookup is ticked. Reverse name lookups for discovered addresses go to your system resolver.

## Stored data

`data/` holds network inventory and findings. It is excluded from Git. Treat exported reports as sensitive. API keys belong in `.env`, also excluded.
