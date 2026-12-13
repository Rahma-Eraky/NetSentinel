from ..scanning.parser import port_in_spec

SENSITIVE_PORTS = {21, 23, 139, 445, 512, 513, 514, 1524, 2049, 3306, 3389, 5432, 5900}


def change(kind: str, level: str, asset_id: int, title: str, **detail) -> dict:
    return {"kind": kind, "level": level, "asset_id": asset_id, "title": title, "detail": detail}


def describe(port: dict) -> str:
    return " ".join(filter(None, (port.get("service"), port.get("product"), port.get("version")))) or "unidentified service"


def service_differs(old: dict, new: dict) -> bool:
    return any(old.get(k) and new.get(k) and old[k] != new[k] for k in ("service", "product", "version"))


def compare_ports(asset_id: int, ip: str, old: dict, new: dict) -> list[dict]:
    changes = []
    keys = sorted(set(old["ports"]) | set(new["ports"]))
    for protocol, number in keys:
        covered = all(port_in_spec(number, side["scanned"].get(protocol, "")) for side in (old, new))
        if not covered:
            continue
        before = old["ports"].get((protocol, number))
        after = new["ports"].get((protocol, number))
        was_open = bool(before) and before["state"] == "open"
        is_open = bool(after) and after["state"] == "open"
        label = f"{protocol.upper()} {number}"
        if is_open and not was_open:
            level = "alert" if number in SENSITIVE_PORTS else "notice"
            changes.append(
                change("port_opened", level, asset_id, f"{label} opened on {ip}", port=number, protocol=protocol,
                       before=before["state"] if before else "not open", after="open", service=describe(after))
            )
        elif was_open and not is_open:
            changes.append(
                change("port_closed", "info", asset_id, f"{label} no longer open on {ip}", port=number, protocol=protocol,
                       before="open", after=after["state"] if after else "not open", service=describe(before))
            )
        elif was_open and is_open and service_differs(before, after):
            changes.append(
                change("service_changed", "notice", asset_id, f"Service changed on {ip} {label}", port=number, protocol=protocol,
                       before=describe(before), after=describe(after))
            )
    return changes


def compare(previous: dict, current: dict, known_before: set[int]) -> list[dict]:
    changes = []
    old_hosts, new_hosts = previous["hosts"], current["hosts"]
    for asset_id, host in new_hosts.items():
        if asset_id not in old_hosts:
            found_by = ", ".join(sorted(m.upper() for m in host["methods"]))
            if asset_id in known_before and host["ip"] in previous["targets"]:
                changes.append(change("device_returned", "info", asset_id, f"{host['ip']} is back", found_by=found_by))
            elif asset_id not in known_before and host["ip"] in previous["targets"]:
                changes.append(change("new_device", "alert", asset_id, f"New device at {host['ip']}", mac=host["mac"], found_by=found_by))
    for asset_id, old in old_hosts.items():
        new = new_hosts.get(asset_id)
        if new is None:
            if old["ip"] in current["targets"]:
                changes.append(
                    change("device_missing", "notice", asset_id, f"{old['ip']} was not observed", mac=old["mac"],
                           previously_found_by=", ".join(sorted(m.upper() for m in old["methods"])),
                           note="Silence does not prove the device is gone.")
                )
            continue
        if old["mac"] and new["mac"] and old["mac"] != new["mac"]:
            changes.append(change("mac_changed", "alert", asset_id, f"{new['ip']} answers with a different MAC address", before=old["mac"], after=new["mac"]))
        if old["ip"] != new["ip"]:
            changes.append(change("address_changed", "notice", asset_id, f"Device moved from {old['ip']} to {new['ip']}", before=old["ip"], after=new["ip"]))
        if old["enumerated"] and new["enumerated"]:
            changes += compare_ports(asset_id, new["ip"], old, new)
    return changes
