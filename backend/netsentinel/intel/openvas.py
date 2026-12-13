import ipaddress
import re

from defusedxml import ElementTree

CVE = re.compile(r"CVE-\d{4}-\d{4,}")
MAX_RESULTS = 5000


class ReportError(ValueError):
    pass


def text(element, path: str) -> str:
    found = element.find(path)
    return (found.text or "").strip() if found is not None else ""


def tag_fields(nvt) -> dict:
    fields = {}
    for part in text(nvt, "tags").split("|"):
        key, separator, value = part.partition("=")
        if separator:
            fields[key] = value.strip()
    return fields


def number(value: str) -> float | None:
    try:
        parsed = float(value)
    except ValueError:
        return None
    return parsed if 0 <= parsed <= 10 else None


def parse_result(result) -> dict | None:
    nvt = result.find("nvt")
    host_element = result.find("host")
    host = (host_element.text or "").strip() if host_element is not None else ""
    try:
        host = str(ipaddress.IPv4Address(host))
    except ValueError:
        return None
    port_text, _, protocol = text(result, "port").partition("/")
    cves, fields, solution = set(), {}, ""
    if nvt is not None:
        fields = tag_fields(nvt)
        cves.update(ref.get("id", "") for ref in nvt.findall("refs/ref") if ref.get("type") == "cve")
        cves.update(CVE.findall(text(nvt, "cve")))
        solution = text(nvt, "solution") or fields.get("solution", "")
    qod = text(result, "qod/value")
    severity = number(text(result, "severity"))
    return {
        "host": host,
        "port": int(port_text) if port_text.isdigit() else None,
        "protocol": protocol or None,
        "name": (text(result, "name") or (text(nvt, "name") if nvt is not None else "") or "Unnamed result")[:300],
        "threat": text(result, "threat") or "Unknown",
        "severity": severity,
        "qod": int(qod) if qod.isdigit() else None,
        "cves": sorted(c for c in cves if CVE.fullmatch(c)),
        "description": (fields.get("summary") or text(result, "description"))[:2000],
        "solution": solution[:2000],
    }


def parse(content: bytes) -> tuple[list[dict], int, dict]:
    try:
        root = ElementTree.fromstring(content)
    except Exception as error:
        raise ReportError(f"This is not a readable XML report: {error}") from None
    elements = root.findall(".//results/result")
    if root.tag not in ("report", "get_reports_response") or not elements:
        raise ReportError("No results found. Export the report from Greenbone or OpenVAS in XML format.")
    if len(elements) > MAX_RESULTS:
        raise ReportError(f"The report holds more than {MAX_RESULTS} results. Filter it before exporting.")
    parsed = [parse_result(e) for e in elements]
    results = [r for r in parsed if r]
    return results, len(parsed) - len(results), export_filter(root)


def export_filter(root) -> dict:
    full, filtered = text(root, ".//result_count/full"), text(root, ".//result_count/filtered")
    term = text(root, ".//filters/term")
    quality = re.search(r"\bmin_qod=(\d+)", term)
    return {
        "total": int(full) if full.isdigit() else None,
        "exported": int(filtered) if filtered.isdigit() else None,
        "min_qod": int(quality.group(1)) if quality else None,
    }


def compare(results: list[dict], findings: list[dict]) -> dict:
    theirs = {(r["host"], cve) for r in results for cve in r["cves"]}
    ours = {(f["ip"], f["cve_id"]): f for f in findings if f["cve_id"]}
    return {
        "both": [{"host": h, "cve": c, "grade": ours[(h, c)]["grade"]} for h, c in sorted(theirs & set(ours))],
        "openvas_only": [{"host": h, "cve": c} for h, c in sorted(theirs - set(ours))],
        "netsentinel_only": [{"host": h, "cve": c, "grade": ours[(h, c)]["grade"]} for h, c in sorted(set(ours) - theirs)],
        "openvas_without_cve": sum(1 for r in results if not r["cves"]),
        "netsentinel_checks": sum(1 for f in findings if not f["cve_id"]),
    }
