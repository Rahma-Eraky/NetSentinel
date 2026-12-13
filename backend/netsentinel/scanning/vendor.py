import re
from functools import lru_cache
from pathlib import Path

IEEE_LINE = re.compile(r"^([0-9A-F]{2})-([0-9A-F]{2})-([0-9A-F]{2})\s+\(hex\)\s+(.+)$")
NMAP_LINE = re.compile(r"^([0-9A-F]{6})\s+(.+)$")
SOURCES = (
    (Path("/usr/share/nmap/nmap-mac-prefixes"), NMAP_LINE),
    (Path("/usr/share/ieee-data/oui.txt"), IEEE_LINE),
)


@lru_cache(maxsize=1)
def table() -> dict[str, str]:
    for path, pattern in SOURCES:
        if not path.is_file():
            continue
        found = {}
        for line in path.read_text(errors="replace").splitlines():
            match = pattern.match(line.strip())
            if match:
                *parts, name = match.groups()
                found["".join(parts)] = name.strip()
        return found
    return {}


def lookup(mac: str | None) -> str | None:
    if not mac:
        return None
    digits = mac.replace(":", "").replace("-", "").upper()
    if len(digits) != 12:
        return None
    if int(digits[:2], 16) & 0b10:
        return "Locally administered address"
    return table().get(digits[:6])
