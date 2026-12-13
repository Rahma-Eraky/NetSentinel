import re
from dataclasses import dataclass

CONCRETE_VERSION = re.compile(r"^\d+(\.\d+)*[a-z]?([._-]?(p|rc|beta|alpha)\d*)?$", re.IGNORECASE)
PATCH_SUFFIX = re.compile(r"^(\d+(?:\.\d+)*)(p\d+)$", re.IGNORECASE)
DISTRO_REVISION = re.compile(r"-\d+(\.\d+)*(ubuntu|debian|\+deb|build)\S*$", re.IGNORECASE)
RANGE_MARKERS = re.compile(r"\s-\s|\.x\b|\bor\b", re.IGNORECASE)
TOKEN = re.compile(r"^[a-z0-9_.\-~+]+$")
ALIASES = {
    ("vsftpd", "vsftpd"): (("vsftpd_project", "vsftpd"), ("beasts", "vsftpd")),
}
DISTRO_MARKERS = ("ubuntu", "debian", "+deb", ".el", "fedora", "centos", "red hat", "suse", "raspbian", "alpine")


@dataclass(frozen=True)
class Product:
    vendor: str
    product: str
    version: str | None
    update: str | None = None
    part: str = "a"
    reported_range: str | None = None

    def match_string(self) -> str:
        base = f"cpe:2.3:{self.part}:{self.vendor}:{self.product}:{self.version}"
        return f"{base}:{self.update}" if self.update else base


def split_version(text: str | None) -> tuple[str | None, str | None]:
    if not text:
        return None, None
    head = DISTRO_REVISION.sub("", text.strip().split(" ")[0].lower())
    if not CONCRETE_VERSION.match(head):
        return None, None
    patched = PATCH_SUFFIX.match(head)
    if patched:
        return patched.group(1), patched.group(2)
    return head, None


def products_from(cpes: list[str], detected_version: str | None) -> list[Product]:
    found = []
    imprecise = detected_version if detected_version and RANGE_MARKERS.search(detected_version) else None
    for cpe in cpes:
        if not cpe.startswith("cpe:/a:"):
            continue
        parts = cpe[len("cpe:/") :].split(":")
        if len(parts) < 3 or not all(TOKEN.match(p) for p in parts[1:3]):
            continue
        vendor, product = parts[1], parts[2]
        version, update = split_version(parts[3] if len(parts) > 3 and parts[3] else detected_version)
        for alias_vendor, alias_product in ALIASES.get((vendor, product), ((vendor, product),)):
            found.append(Product(alias_vendor, alias_product, version, update, reported_range=imprecise))
    return found


def distribution_packaged(*texts: str | None) -> bool:
    blob = " ".join(t for t in texts if t).lower()
    return any(marker in blob for marker in DISTRO_MARKERS)
