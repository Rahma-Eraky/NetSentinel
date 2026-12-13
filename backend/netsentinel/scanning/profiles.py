from dataclasses import dataclass

SAFE_SCRIPTS = "banner,ftp-anon,http-server-header,smb-security-mode"


@dataclass(frozen=True)
class Profile:
    key: str
    name: str
    summary: str
    nmap_args: tuple[str, ...] | None
    privileged_mode: str | None = None


PROFILES = {
    p.key: p
    for p in (
        Profile("discovery", "Discovery", "Find live hosts by ICMP, ARP and TCP. No port scan.", None),
        Profile(
            "quick",
            "Quick",
            "Discovery, then the 100 most common TCP ports with light version detection.",
            ("-sT", "-sV", "--version-light", "--top-ports", "100"),
        ),
        Profile(
            "standard",
            "Standard",
            "Discovery, then the 1000 most common TCP ports, versions and four non-intrusive scripts.",
            ("-sT", "-sV", "--top-ports", "1000", "--script", SAFE_SCRIPTS),
        ),
        Profile(
            "full",
            "Full TCP",
            "Discovery, then all 65535 TCP ports, versions and four non-intrusive scripts. Slow.",
            ("-sT", "-sV", "-p", "1-65535", "--script", SAFE_SCRIPTS),
        ),
        Profile(
            "os",
            "SYN and OS",
            "SYN scan of 1000 TCP ports with versions and operating system detection. Needs the helper.",
            None,
            "syn-os",
        ),
        Profile("udp", "UDP top 20", "The 20 most common UDP ports. Needs the helper.", None, "udp"),
    )
}
