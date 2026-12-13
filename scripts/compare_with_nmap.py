#!/usr/bin/env python3
import json
import sys
import xml.etree.ElementTree as ElementTree


def nmap_ports(path: str) -> dict:
    found = {}
    for port in ElementTree.parse(path).getroot().iterfind("host/ports/port"):
        service = port.find("service")
        get = (lambda k: service.get(k)) if service is not None else (lambda k: None)
        scripts = sorted(s.get("id") for s in port.findall("script"))
        found[int(port.get("portid"))] = (port.find("state").get("state"), get("name"), get("product"), get("version"), scripts)
    return found


def app_ports(path: str) -> dict:
    host = json.load(open(path))["hosts"][0]
    return {p["port"]: (p["state"], p["service"], p["product"], p["version"], sorted(s["id"] for s in p["scripts"])) for p in host["ports"]}


def main(reference: str, application: str) -> int:
    expected, actual = nmap_ports(reference), app_ports(application)
    differences = [(n, expected.get(n), actual.get(n)) for n in sorted(set(expected) | set(actual)) if expected.get(n) != actual.get(n)]
    print(f"Independent Nmap: {len(expected)} listed ports. NetSentinel: {len(actual)} listed ports.")
    print("Compared per port: state, service, product, version, script identifiers.")
    for number, left, right in differences:
        print(f"  tcp/{number}: nmap={left} app={right}")
    print(f"Differences: {len(differences)}")
    return 1 if differences else 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:]))
