import re
from dataclasses import dataclass

from ..intel.cpe import Product

PRE_RELEASE = {"alpha": -3, "beta": -2, "rc": -1}
PART = re.compile(r"\d+|[a-z]+")


def version_key(text: str) -> list[tuple[int, int, str]]:
    key = []
    for token in PART.findall(text.lower()):
        if token.isdigit():
            key.append((1, int(token), ""))
        elif token in PRE_RELEASE:
            key.append((0, PRE_RELEASE[token], ""))
        else:
            key.append((2, 0, token))
    return key


def compare_versions(left: str, right: str) -> int:
    a, b = version_key(left), version_key(right)
    width = max(len(a), len(b))
    a += [(1, 0, "")] * (width - len(a))
    b += [(1, 0, "")] * (width - len(b))
    return (a > b) - (a < b)


@dataclass(frozen=True)
class Applicability:
    exact: bool
    condition: str | None = None
    fixed_in: str | None = None


def cpe_fields(criteria: str) -> list[str]:
    return re.split(r"(?<!\\):", criteria)


def match_entry(entry: dict, product: Product) -> Applicability | None:
    fields = cpe_fields(entry.get("criteria", ""))
    if len(fields) < 7 or fields[3] != product.vendor or fields[4] != product.product:
        return None
    version, update = fields[5], fields[6].replace("\\", "")
    full = product.version + (product.update or "")
    bounds = {
        k: entry[k]
        for k in ("versionStartIncluding", "versionStartExcluding", "versionEndIncluding", "versionEndExcluding")
        if k in entry
    }
    if bounds:
        rules = (
            ("versionStartIncluding", lambda c: c >= 0),
            ("versionStartExcluding", lambda c: c > 0),
            ("versionEndIncluding", lambda c: c <= 0),
            ("versionEndExcluding", lambda c: c < 0),
        )
        if all(test(compare_versions(full, bounds[name])) for name, test in rules if name in bounds):
            return Applicability(exact=True, fixed_in=bounds.get("versionEndExcluding"))
        return None
    if version == "*":
        return Applicability(exact=False)
    if version == "-" or compare_versions(version, product.version) != 0:
        return None
    if update in ("*", "-", ""):
        return Applicability(exact=True)
    return Applicability(exact=True) if product.update == update.lower() else None


def applicability(cve: dict, product: Product) -> Applicability | None:
    best = None
    for configuration in cve.get("configurations", []):
        nodes = configuration.get("nodes", [])
        for node in nodes:
            for entry in node.get("cpeMatch", []):
                if not entry.get("vulnerable"):
                    continue
                result = match_entry(entry, product)
                if result is None:
                    continue
                condition = None
                if configuration.get("operator") == "AND":
                    others = [
                        cpe_fields(e["criteria"])[4]
                        for other in nodes
                        if other is not node
                        for e in other.get("cpeMatch", [])
                    ]
                    if others:
                        condition = ", ".join(sorted(set(others))[:4])
                candidate = Applicability(result.exact, condition, result.fixed_in)
                if best is None or (candidate.exact and not candidate.condition):
                    best = candidate
    return best


def choose_metric(cve: dict) -> dict:
    metrics = cve.get("metrics", {})
    for name in ("cvssMetricV31", "cvssMetricV30", "cvssMetricV40", "cvssMetricV2"):
        entries = metrics.get(name) or []
        if not entries:
            continue
        chosen = next((e for e in entries if e.get("type") == "Primary"), entries[0])
        data = chosen.get("cvssData", {})
        source = chosen.get("source", "unknown")
        label = "NVD" if source == "nvd@nist.gov" else f"CNA or ADP ({source})"
        version = data.get("version", name[-2:])
        return {"score": data.get("baseScore"), "source": f"{label}, CVSS {version}", "vector": data.get("vectorString")}
    return {"score": None, "source": None, "vector": None}


def cia_from_vector(vector: str | None) -> list[str]:
    if not vector:
        return []
    parts = dict(p.split(":", 1) for p in vector.split("/") if ":" in p)
    names = (("Confidentiality", "C", "VC"), ("Integrity", "I", "VI"), ("Availability", "A", "VA"))
    return [name for name, old, new in names if parts.get(old, parts.get(new, "N")) != "N"]
