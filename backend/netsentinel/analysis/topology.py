SERVER_SERVICES = {"http", "https", "ftp", "smtp", "domain", "mysql", "postgresql", "nfs", "telnet", "ms-sql-s", "imap", "pop3"}
WORKSTATION_SERVICES = {"ms-wbt-server", "msrpc"}


def infer_role(ip: str, gateway: str | None, ports: list, os_matches: list) -> dict:
    if gateway and ip == gateway:
        return {"role": "gateway", "certainty": "observed", "basis": "It is the default route of this sensor."}
    open_services = {p.service for p in ports if p.state == "open" and p.service}
    served = sorted(open_services & SERVER_SERVICES)
    if served:
        return {"role": "server", "certainty": "inferred", "basis": f"Offers {', '.join(served)}."}
    system = os_matches[0]["name"] if os_matches else ""
    if open_services & WORKSTATION_SERVICES and "Server" not in system:
        return {"role": "workstation", "certainty": "inferred", "basis": "Offers desktop remote services and no server services."}
    return {"role": "unknown", "certainty": "unknown", "basis": "No evidence of what this device does."}
