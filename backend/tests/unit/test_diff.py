from netsentinel.analysis.diff import compare


def port(state="open", service="http", version=None):
    return {"state": state, "service": service, "product": None, "version": version}


def host(ip="192.168.56.20", mac="aa", ports=None, enumerated=True, spec="1-1000"):
    return {"ip": ip, "mac": mac, "methods": ["arp"], "enumerated": enumerated, "scanned": {"tcp": spec}, "ports": ports or {}}


def view(hosts, targets=("192.168.56.20", "192.168.56.30")):
    return {"hosts": hosts, "targets": set(targets)}


def kinds(changes):
    return sorted(c["kind"] for c in changes)


def test_identical_snapshots_produce_nothing():
    snapshot = view({1: host(ports={("tcp", 80): port()})})
    assert compare(snapshot, snapshot, {1}) == []


def test_new_returned_and_missing_devices():
    old = view({1: host()})
    new = view({2: host("192.168.56.30", "bb")})
    assert kinds(compare(old, new, {1})) == ["device_missing", "new_device"]
    assert kinds(compare(old, new, {1, 2})) == ["device_missing", "device_returned"]


def test_hosts_that_were_not_targeted_are_not_reported_missing():
    assert compare(view({1: host()}), view({}, targets=("192.168.56.30",)), {1}) == []


def test_port_changes_and_their_urgency():
    old = view({1: host(ports={("tcp", 80): port(version="2.2.8")})})
    new = view({1: host(ports={("tcp", 80): port(version="2.4.66"), ("tcp", 23): port(service="telnet")})})
    changes = compare(old, new, {1})
    assert kinds(changes) == ["port_opened", "service_changed"]
    assert next(c for c in changes if c["kind"] == "port_opened")["level"] == "alert"
    assert kinds(compare(new, old, {1})) == ["port_closed", "service_changed"]


def test_ports_outside_either_scan_range_are_ignored():
    old = view({1: host(spec="1-100")})
    new = view({1: host(spec="1-65535", ports={("tcp", 6667): port(service="irc")})})
    assert compare(old, new, {1}) == []


def test_unenumerated_hosts_produce_no_port_changes():
    old = view({1: host(ports={("tcp", 80): port()})})
    new = view({1: host(enumerated=False)})
    assert compare(old, new, {1}) == []


def test_mac_change_is_an_alert():
    changes = compare(view({1: host(mac="aa")}), view({1: host(mac="bb")}), {1})
    assert changes[0]["kind"] == "mac_changed" and changes[0]["level"] == "alert"
