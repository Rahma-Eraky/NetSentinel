CIDR = "10.77.0.0/24"
SENSOR = {"ip": "10.77.0.5", "mac": "02:00:00:77:00:05", "interface": "demo0", "gateway": None}
SCANNED = "1-1024,1524,2049,2121,3306,3389,5432,5900,6000,6667,8009,8180"


def mac(last: int) -> str:
    return f"02:00:00:77:00:{last:02x}"


def port(number: int, service: str, product: str | None = None, version: str | None = None, cpes=(), extra=None, scripts=()) -> dict:
    return {
        "port": number, "service": service, "product": product, "version": version, "cpes": list(cpes), "extra": extra,
        "scripts": [{"id": i, "output": o} for i, o in scripts],
    }


FTP_OLD = port(21, "ftp", "vsftpd", "2.3.4", ["cpe:/a:vsftpd:vsftpd:2.3.4"], scripts=[("ftp-anon", "Anonymous FTP login allowed (FTP code 230)")])
SSH_OLD = port(22, "ssh", "OpenSSH", "4.7p1 Debian 8ubuntu1", ["cpe:/a:openbsd:openssh:4.7p1"], extra="protocol 2.0")
TELNET = port(23, "telnet", "Linux telnetd")
HTTP_OLD = port(
    80, "http", "Apache httpd", "2.2.8", ["cpe:/a:apache:http_server:2.2.8"], extra="(Ubuntu) DAV/2",
    scripts=[("http-server-header", "Apache/2.2.8 (Ubuntu) DAV/2")],
)
SMB = port(445, "netbios-ssn", "Samba smbd", "3.X - 4.X", ["cpe:/a:samba:samba"], extra="workgroup: WORKGROUP")
MYSQL = port(3306, "mysql", "MySQL", "5.0.51a-3ubuntu5", ["cpe:/a:mysql:mysql:5.0.51a-3ubuntu5"])
SSH_NEW = port(22, "ssh", "OpenSSH", "9.9p1 Ubuntu 3ubuntu3", ["cpe:/a:openbsd:openssh:9.9p1"], extra="Ubuntu Linux; protocol 2.0")
HTTP_NEW = port(80, "http", "Apache httpd", "2.4.66", ["cpe:/a:apache:http_server:2.4.66"], extra="(Ubuntu)", scripts=[("http-server-header", "Apache/2.4.66 (Ubuntu)")])
HTTP_QUIET = port(80, "http", "Apache httpd", None, ["cpe:/a:apache:http_server"])
RPC = port(135, "msrpc", "Microsoft Windows RPC")
CIFS = port(445, "microsoft-ds", None, None)
RDP = port(3389, "ms-wbt-server", "Microsoft Terminal Services")
IRC = port(6667, "irc", "UnrealIRCd", "3.2.8.1", ["cpe:/a:unrealircd:unrealircd:3.2.8.1"])

LINUX = [{"name": "Linux 2.6.9 - 2.6.33", "accuracy": 96, "type": "general purpose", "cpes": []}]
WINDOWS = [{"name": "Microsoft Windows 11", "accuracy": 92, "type": "general purpose", "cpes": []}]
SIGNING = [{"id": "smb-security-mode", "output": "account_used: guest\n  message_signing: disabled (dangerous, but default)"}]


def host(last: int, ports: list, seen=("icmp", "tcp", "arp"), name=None, os=(), scripts=()) -> dict:
    return {"ip": f"10.77.0.{last}", "mac": mac(last), "ports": ports, "seen": seen, "name": name, "os": list(os), "scripts": list(scripts)}


LEGACY = host(10, [FTP_OLD, SSH_OLD, TELNET, HTTP_OLD, SMB, MYSQL], name="files.demo.lab", os=LINUX, scripts=SIGNING)
WEB = host(20, [SSH_NEW, HTTP_NEW], name="web.demo.lab")
DESKTOP = host(30, [RPC, CIFS, RDP], name="desk-01.demo.lab", os=WINDOWS)
SILENT = host(41, [], seen=("arp",), name="desk-02.demo.lab")

SCENARIOS = [
    {
        "title": "Baseline",
        "duration": 148,
        "lesson": "The first scan is the reference. 10.77.0.41 answers only ARP: it drops ICMP and has no listening TCP port, so a ping sweep alone would miss it.",
        "hosts": [LEGACY, WEB, DESKTOP, SILENT],
    },
    {
        "title": "Drift",
        "duration": 173,
        "lesson": "An unknown machine joined, a database port opened on the web server and a desktop stopped answering. Each is a change to explain, not proof of an attack.",
        "hosts": [LEGACY, host(20, [SSH_NEW, HTTP_NEW, port(3306, "mysql", "MySQL", "8.4.3", ["cpe:/a:mysql:mysql:8.4.3"])], name="web.demo.lab"), DESKTOP, host(77, [IRC])],
    },
    {
        "title": "After remediation",
        "duration": 131,
        "lesson": "FTP and Telnet were disabled, MySQL was bound to localhost, the web server stopped announcing its version and the unknown machine was removed. Compare with the baseline: hiding a version patches nothing, so the Apache CVEs show as not rechecked rather than resolved.",
        "hosts": [host(10, [SSH_OLD, HTTP_QUIET, SMB], name="files.demo.lab", os=LINUX, scripts=SIGNING), WEB, DESKTOP, SILENT],
    },
]
