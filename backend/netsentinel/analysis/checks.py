from dataclasses import dataclass


@dataclass(frozen=True)
class Rule:
    key: str
    title: str
    rating: float
    why: str
    remediation: str
    cia: tuple[str, ...]
    services: tuple[str, ...]


RULES = (
    Rule(
        "bindshell",
        "Unauthenticated command shell is listening",
        9.8,
        "Anyone who can reach this port gets a command prompt without a password.",
        "Treat the host as compromised or deliberately vulnerable. Stop the listener, find what starts it and rebuild the host from a trusted image.",
        ("Confidentiality", "Integrity", "Availability"),
        ("bindshell",),
    ),
    Rule(
        "telnet",
        "Telnet sends logins in clear text",
        7.5,
        "User names, passwords and commands can be read by anyone able to observe the traffic.",
        "Disable the Telnet service and use SSH.",
        ("Confidentiality", "Integrity"),
        ("telnet",),
    ),
    Rule(
        "rservices",
        "Legacy remote shell service is exposed",
        7.5,
        "rexec, rlogin and rsh rely on clear-text credentials or host trust that is easy to abuse.",
        "Remove the r-services packages and disable them in inetd. Use SSH.",
        ("Confidentiality", "Integrity"),
        ("exec", "login", "shell"),
    ),
    Rule(
        "ftp",
        "FTP transfers credentials in clear text",
        5.3,
        "FTP logins and files cross the network unencrypted.",
        "Replace FTP with SFTP, or require TLS. Disable it if nothing uses it.",
        ("Confidentiality",),
        ("ftp",),
    ),
    Rule(
        "vnc",
        "Remote desktop (VNC) is reachable",
        6.5,
        "VNC gives interactive control of the host and often has only a short password.",
        "Bind VNC to localhost and tunnel it through SSH, or restrict it to named addresses.",
        ("Confidentiality", "Integrity"),
        ("vnc",),
    ),
    Rule(
        "database",
        "Database is reachable over the network",
        5.3,
        "A database that clients do not need to reach directly adds attack surface around the most valuable data.",
        "Bind the database to localhost or restrict the port to the application servers.",
        ("Confidentiality", "Integrity"),
        ("mysql", "postgresql", "ms-sql-s", "mongodb", "redis", "oracle-tns"),
    ),
    Rule(
        "smb",
        "Windows file sharing is reachable",
        5.3,
        "SMB exposes shares and account information to every host on the segment.",
        "Disable file sharing where unused, otherwise restrict ports 139 and 445 and require message signing.",
        ("Confidentiality", "Integrity"),
        ("netbios-ssn", "microsoft-ds"),
    ),
    Rule(
        "nfs",
        "NFS or RPC port mapper is reachable",
        5.3,
        "RPC and NFS disclose exported services and can expose file systems to other hosts.",
        "Stop NFS and rpcbind if unused, otherwise limit exports and source addresses.",
        ("Confidentiality", "Integrity"),
        ("rpcbind", "nfs"),
    ),
)

ANONYMOUS_FTP = Rule(
    "ftp-anonymous",
    "Anonymous FTP login is accepted",
    6.5,
    "Anyone can log in without credentials and read whatever the FTP root contains.",
    "Set anonymous_enable=NO, or remove anonymous access in the FTP server configuration.",
    ("Confidentiality",),
    (),
)
SMB_SIGNING = Rule(
    "smb-signing",
    "SMB message signing is disabled",
    5.3,
    "Unsigned SMB sessions can be altered or relayed by a host positioned between client and server.",
    "Require SMB signing on the server.",
    ("Integrity",),
    (),
)
DISCLOSURE = Rule(
    "version-disclosure",
    "Web server announces its software version",
    2.6,
    "An exact version lets an observer look up known weaknesses before touching anything else.",
    "Set ServerTokens Prod and ServerSignature Off in Apache, server_tokens off in nginx, and remove X-Powered-By.",
    ("Confidentiality",),
    (),
)


def script_output(port, script_id: str) -> str:
    return next((s.get("output") or "" for s in port.scripts if s.get("id") == script_id), "")


def port_evidence(port) -> list[dict]:
    product = " ".join(filter(None, (port.product, port.version, port.extra_info)))
    label = f"{port.protocol.upper()} {port.port} {port.state} ({port.reason})"
    return [{"source": "Nmap port scan", "detail": label}, {"source": "Service detection", "detail": f"{port.service or 'unknown'} {product}".strip()}]


def port_checks(port) -> list[tuple[Rule, list[dict]]]:
    if port.state != "open":
        return []
    found = []
    for rule in RULES:
        if port.service in rule.services:
            found.append((rule, port_evidence(port)))
    anonymous = script_output(port, "ftp-anon")
    if "Anonymous FTP login allowed" in anonymous:
        found.append((ANONYMOUS_FTP, port_evidence(port) + [{"source": "Script ftp-anon", "detail": anonymous[:400]}]))
    header = script_output(port, "http-server-header")
    if header and any(c.isdigit() for c in header):
        found.append((DISCLOSURE, port_evidence(port) + [{"source": "HTTP Server header", "detail": header.strip()[:300]}]))
    return found


def host_checks(scripts: list[dict]) -> list[tuple[Rule, list[dict]]]:
    for script in scripts:
        output = script.get("output") or ""
        if script.get("id") == "smb-security-mode" and "message_signing: disabled" in output:
            return [(SMB_SIGNING, [{"source": "Script smb-security-mode", "detail": output.strip()[:400]}])]
    return []
