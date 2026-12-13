import io
import struct

import pytest

from netsentinel.traffic import anomaly, features_v2, synthetic
from netsentinel.traffic.analyze import summarize
from netsentinel.traffic.decode import CaptureError, read_capture
from netsentinel.traffic.evaluate import label_windows, metrics
from netsentinel.traffic.features import windows


@pytest.fixture(scope="module")
def incident():
    packets, truncated = read_capture(synthetic.incident())
    assert not truncated
    return packets


@pytest.fixture(scope="module")
def baseline_windows():
    return windows(read_capture(synthetic.baseline())[0])


def kinds(packets):
    return {(d["kind"], d["source"]) for d in summarize(packets, False)["detections"]}


def test_decodes_headers_from_a_capture(incident):
    syn = next(p for p in incident if p.protocol == "TCP" and p.src == synthetic.INTRUDER)
    assert syn.dst == synthetic.SERVER and syn.flags == 0x02 and syn.payload == 0
    question = next(p for p in incident if p.dns_name and not p.dns_response)
    assert question.dport == 53 and "." in question.dns_name


def test_each_planted_behaviour_is_detected_once(incident):
    assert kinds(incident) == {
        ("port_scan", synthetic.INTRUDER),
        ("host_sweep", synthetic.INTRUDER),
        ("dns_long_names", synthetic.INTRUDER),
        ("arp_conflict", synthetic.SERVER),
        ("cleartext", synthetic.CLIENT),
    }


def test_normal_traffic_raises_no_detection():
    assert kinds(read_capture(synthetic.baseline())[0]) == set()


def test_login_values_are_never_kept(incident):
    assert "demo\\r" not in str(summarize(incident, False))
    assert {p.cleartext for p in incident if p.cleartext} == {"FTP login command"}


def test_conversations_are_oriented_from_client_to_server(incident):
    flows = summarize(incident, False)["conversations"]
    web = next(f for f in flows if f["port"] == 80)
    assert web["server"] == synthetic.SERVER and web["syn"] >= 1 and web["accepted"] == web["syn"]


def test_reads_pcapng():
    frame = b"\xff" * 6 + b"\x02" * 6 + struct.pack("!H", 0x86DD) + bytes(40)

    def block(kind, body):
        body += bytes(-len(body) % 4)
        return struct.pack("<II", kind, len(body) + 12) + body + struct.pack("<I", len(body) + 12)

    content = (
        block(0x0A0D0D0A, struct.pack("<IHHq", 0x1A2B3C4D, 1, 0, -1))
        + block(1, struct.pack("<HHI", 1, 0, 65535))
        + block(6, struct.pack("<IIIII", 0, 0, 5_000_000, len(frame), len(frame)) + frame)
    )
    packets, _ = read_capture(content)
    assert packets[0].protocol == "IPv6" and packets[0].time == 5.0


@pytest.mark.parametrize("content", [b"", b"not a capture at all", struct.pack("<IHHiIII", 0xA1B2C3D4, 2, 4, 0, 0, 65535, 1)])
def test_refuses_files_that_hold_no_packets(content):
    with pytest.raises(CaptureError):
        read_capture(content)


def test_garbage_frames_do_not_crash_the_decoder():
    capture = synthetic.Capture(1, 1000.0)
    for size in (0, 3, 13, 14, 20, 33, 60):
        capture.frames.append((1000.0 + size, bytes(range(256))[:size]))
        capture.frame(1100.0 + size, b"\1" * 6, b"\2" * 6, 0x0800, bytes([0x4F] * size))
        capture.frame(1200.0 + size, b"\1" * 6, b"\2" * 6, 0x0806, bytes(size))
    packets, _ = read_capture(capture.to_pcap())
    assert summarize(packets, False)["packets"] == 21


def test_packet_limit_is_reported():
    packets, truncated = read_capture(synthetic.baseline(), limit=10)
    assert len(packets) == 10 and truncated


def test_windows_count_attempts_and_refusals(incident):
    scan = max((w for w in windows(incident) if w["source"] == synthetic.INTRUDER), key=lambda w: w["features"]["ports"])
    assert scan["features"]["ports"] > 100 and scan["features"]["failed_ratio"] == 1.0


def test_profile_flags_the_scan_and_explains_it(baseline_windows, incident):
    scored = anomaly.Profile(baseline_windows).score(windows(incident))
    scan = max((w for w in scored if w["source"] == synthetic.INTRUDER), key=lambda w: w["score"])
    assert scan["flagged"] and scan["differences"]
    normal = [w for w in scored if w["source"] != synthetic.INTRUDER]
    assert sum(w["flagged"] for w in normal) / len(normal) < 0.1


def test_scores_are_reproducible(baseline_windows, incident):
    test = windows(incident)
    assert anomaly.Profile(baseline_windows).score(test) == anomaly.Profile(baseline_windows).score(test)


def test_a_short_baseline_is_refused(baseline_windows):
    with pytest.raises(anomaly.NotEnoughBaseline):
        anomaly.Profile(baseline_windows[:5])


def test_metrics_count_each_outcome():
    result = metrics([True, True, False, False], ["scan", "normal", "scan", "normal"])
    assert (result["true_positive"], result["false_positive"], result["false_negative"], result["true_negative"]) == (1, 1, 1, 1)
    assert result["by_kind"] == {"scan": {"windows": 2, "detected": 1}}


def test_only_the_actor_is_labelled():
    window = {"source": "10.0.0.1", "start": 100.0, "features": {}}
    phases = [{"start": 90, "end": 110, "label": "scan"}]
    assert label_windows([window, {**window, "source": "10.0.0.2"}], phases, "10.0.0.1") == [(window, "scan")]


def test_offloaded_segments_keep_their_transport_header():
    capture = synthetic.Capture(1, 1000.0)
    capture.tcp(0, "10.0.0.1", "10.0.0.2", 40000, 80, 0x02)
    time, frame = capture.frames[0]
    capture.frames[0] = (time, frame[:16] + bytes(2) + frame[18:])
    packet = read_capture(capture.to_pcap())[0][0]
    assert (packet.protocol, packet.dport, packet.flags) == ("TCP", 80, 0x02)


def test_impossible_timestamps_are_refused():
    content = struct.pack("<IHHiIII", 0xA1B2C3D4, 2, 4, 0, 0, 65535, 1)
    content += struct.pack("<IIII", 4_200_000_000, 0, 14, 14) + bytes(14)
    with pytest.raises(CaptureError):
        read_capture(content)


def test_server_replies_are_not_activity_in_the_improved_windows(incident):
    sources = {w["source"] for w in features_v2.windows(incident)}
    assert synthetic.SERVER not in sources and synthetic.INTRUDER in sources


def test_a_host_renewing_its_lease_is_not_windowed_for_its_replies():
    capture = synthetic.Capture(1, 1000.0)
    capture.udp(0, "10.0.0.2", "10.0.0.9", 68, 67, bytes(20))
    for second in range(20, 60, 5):
        capture.session(second, "10.0.0.1", "10.0.0.2", 80, b"GET /", bytes(3000))
    packets = read_capture(capture.to_pcap())[0]
    assert sum(w["source"] == "10.0.0.2" for w in windows(packets)) > 1
    assert sum(w["source"] == "10.0.0.2" for w in features_v2.windows(packets)) == 0


def test_an_address_sweep_survives_the_maintenance_filter():
    capture = synthetic.Capture(1, 1000.0)
    for n in range(1, 20):
        capture.arp(n * 0.1, "10.0.0.66", f"10.0.0.{n}")
    capture.arp(30, "10.0.0.5", "10.0.0.1")
    sources = [w["source"] for w in features_v2.windows(read_capture(capture.to_pcap())[0])]
    assert sources == ["10.0.0.66"]
