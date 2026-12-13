import json
import shutil
import subprocess

import pytest
from fastapi.testclient import TestClient

from netsentinel.main import create_app
from tests.conftest import FakeNetwork, responding

HOSTS = {"192.168.56.20": responding("08:00:27:00:00:20", "icmp", "tcp")}
SCOPE = {"name": "Lab", "cidr": "192.168.56.0/24", "interface": "vboxnet0", "authorization_note": "Course lab, my own machines."}


@pytest.fixture
def api(settings, make_engine):
    def _engine(database):
        engine = make_engine(HOSTS)
        engine.database = database
        return engine

    app = create_app(settings, engine_factory=lambda database, _: _engine(database))
    client = TestClient(app, base_url=f"http://127.0.0.1:{settings.port}", headers={"X-NetSentinel-Token": settings.token})
    client.app_state = app.state
    return client


def scan_body(scope_id, **changes):
    return {"scope_id": scope_id, "profile": "standard", "confirm_cidr": "192.168.56.0/24", "authorized": True,
            "isolation_confirmed": True, "lookup_cves": True, **changes}


def create_scope(api):
    return api.post("/api/live/scopes", json=SCOPE).json()


def finish(api, body):
    response = api.post("/api/live/scans", json=body)
    assert response.status_code == 202, response.text
    api.app_state.jobs.wait()
    return response.json()["id"]


def test_token_host_and_origin_are_enforced(api):
    assert api.get("/api/status").status_code == 200
    assert api.get("/api/status", headers={"X-NetSentinel-Token": "wrong"}).status_code == 401
    assert api.get("/api/status", headers={"host": "evil.example"}).status_code == 400
    assert api.post("/api/live/scopes", json=SCOPE, headers={"origin": "http://evil.example"}).status_code == 403
    assert "default-src 'self'" in api.get("/api/status").headers["content-security-policy"]


@pytest.mark.parametrize("change", [{"cidr": "8.8.8.0/24"}, {"cidr": "192.168.1.0/24", "interface": "wlp2s0"}, {"authorization_note": "no"}, {"extra": 1}])
def test_bad_scopes_are_refused(api, change):
    assert api.post("/api/live/scopes", json={**SCOPE, **change}).status_code == 422
    assert api.get("/api/live/scopes").json() == []


@pytest.mark.parametrize(
    "change,status",
    [({"authorized": False}, 422), ({"isolation_confirmed": False}, 422), ({"confirm_cidr": "192.168.57.0/24"}, 422),
     ({"targets": ["8.8.8.8"]}, 422), ({"targets": ["192.168.56.20;id"]}, 422), ({"profile": "standard --script=evil"}, 422),
     ({"nmap_args": "-iL /etc/passwd"}, 422), ({"profile": "os"}, 409)],
)
def test_scan_requests_are_refused_and_audited(api, change, status):
    scope = create_scope(api)
    assert api.post("/api/live/scans", json=scan_body(scope["id"], **change)).status_code == status
    assert api.get("/api/live/scans").json() == []


def test_failed_preflight_blocks_the_request(api):
    scope = create_scope(api)
    api.app_state.engine.network = FakeNetwork(up=False)
    response = api.post("/api/live/scans", json=scan_body(scope["id"]))
    assert response.status_code == 409 and "Pre-scan checks failed" in response.json()["detail"]
    assert any(e["outcome"] == "refused" for e in api.get("/api/live/audit").json())


def test_demo_workspace_is_separate_and_cannot_scan(api):
    assert api.get("/api/live/scopes").json() == []
    demo_scope = api.get("/api/demo/scopes").json()[0]
    assert demo_scope["cidr"] == "10.77.0.0/24"
    assert api.post("/api/demo/scans", json=scan_body(demo_scope["id"])).status_code == 400
    assert api.post("/api/demo/scopes", json=SCOPE).status_code == 400
    assert len(api.get("/api/demo/scans").json()) == 3


def test_scan_to_report_workflow(api, tmp_path):
    scope = create_scope(api)
    first = finish(api, scan_body(scope["id"]))
    second = finish(api, scan_body(scope["id"]))
    detail = api.get(f"/api/live/scans/{second}").json()
    assert detail["scan"]["status"] == "completed", detail["scan"]["error"]
    asset = detail["hosts"][0]["asset_id"]
    before = max(f["score"] for f in detail["findings"])
    assert api.patch(f"/api/live/assets/{asset}", json={"importance": 3, "label": "File server"}).status_code == 200
    assert max(f["score"] for f in api.get(f"/api/live/scans/{second}").json()["findings"]) > before
    assert api.get(f"/api/live/assets/{asset}/history").json()[0]["scan_id"] == second
    assert api.get(f"/api/live/compare?before={first}&after={second}").json()["resolved"] == []
    assert api.get(f"/api/live/compare?before={second}&after={first}").status_code == 422
    report = api.get(f"/api/live/scans/{second}/report.json?compare_to={first}").json()
    for key in ("scope", "methodology", "assets", "findings", "limitations", "generated_at", "comparison"):
        assert report[key]
    assert report["data_kind"] == "live assessment"
    assert api.app_state.settings.token not in json.dumps(report)
    pdf = api.get(f"/api/live/scans/{second}/report.pdf?compare_to={first}")
    assert pdf.content.startswith(b"%PDF") and pdf.headers["content-type"] == "application/pdf"
    if shutil.which("pdftotext"):
        path = tmp_path / "report.pdf"
        path.write_bytes(pdf.content)
        text = subprocess.run(["pdftotext", "-layout", str(path), "-"], capture_output=True, text=True).stdout
        for phrase in ("Scope and authorisation", "Methodology", "CVE-2011-2523", "Remediation", "limitations", "Before and after"):
            assert phrase in text
    log = api.get("/api/live/audit.md").text
    assert "| Time (UTC) | Action | Target | Result |" in log and "report.export" in log


def test_hiding_a_version_is_not_reported_as_a_fix(api):
    comparison = api.get("/api/demo/compare?before=1&after=3").json()
    apache = lambda items: [f for f in items if f["title"].endswith("Apache httpd 2.2.8")]
    assert apache(comparison["unverified"]) and not apache(comparison["resolved"])
    resolved = {f["title"] for f in comparison["resolved"]}
    assert "Telnet sends logins in clear text" in resolved and "CVE-2011-2523 in vsftpd 2.3.4" in resolved
    assert "Web server announces its software version" in resolved


def test_script_findings_are_not_resolved_by_a_profile_without_scripts(api):
    before = api.get("/api/demo/scans/1").json()
    after = {**before, "scan": {**before["scan"], "profile": "quick"}}
    from netsentinel.views import rechecked

    anonymous = next(f for f in before["findings"] if f["key"].startswith("ftp-anonymous:"))
    assert rechecked(anonymous, before) and not rechecked(anonymous, after)


def test_demo_report_does_not_claim_that_anything_was_probed(api):
    report = api.get("/api/demo/scans/3/report.json").json()
    assert report["methodology"][0].startswith("These are generated teaching records")
    assert not any("probed" in step or "Nmap" in step for step in report["methodology"])


def test_oversized_and_unsized_bodies_are_refused(api):
    assert api.post("/api/live/scopes", content=b"x" * 70_000, headers={"content-type": "application/json"}).status_code == 413
    assert api.post("/api/live/scopes", content=iter([b"{}"]), headers={"content-type": "application/json"}).status_code == 413


def upload(api, name, content, space="live"):
    return api.post(f"/api/{space}/captures?name={name}", content=content, headers={"content-type": "application/vnd.tcpdump.pcap"})


def test_capture_import_analysis_and_anomaly_scoring(api):
    from netsentinel.traffic import synthetic

    first = upload(api, "normal.pcap", synthetic.baseline())
    second = upload(api, "incident.pcap", synthetic.incident())
    assert first.status_code == second.status_code == 201, second.text
    detail = api.get(f"/api/live/captures/{second.json()['id']}").json()
    assert detail["summary"]["detections"] and len(detail["sha256"]) == 64
    scored = api.get(f"/api/live/captures/{second.json()['id']}/anomalies?baseline={first.json()['id']}").json()
    assert any(w["flagged"] for w in scored["windows"])
    assert api.get(f"/api/live/captures/{first.json()['id']}/anomalies?baseline={first.json()['id']}").status_code == 422
    assert api.delete(f"/api/live/captures/{first.json()['id']}").status_code == 200
    assert [c["name"] for c in api.get("/api/live/captures").json()] == ["incident.pcap"]


def test_capture_uploads_are_checked(api):
    assert upload(api, "junk.pcap", b"junk" * 100).status_code == 422
    assert upload(api, "..%2F..%2Fetc", b"x").status_code == 422
    assert upload(api, "a.pcap", b"x", space="demo").status_code == 400
    assert api.delete("/api/demo/captures/1").status_code == 400
    assert [c["synthetic"] for c in api.get("/api/demo/captures").json()] == [True, True]


def test_openvas_import_is_limited_to_the_scope(api):
    from tests.conftest import FIXTURES

    scope = api.post("/api/live/scopes", json={"name": "Lab", "cidr": "192.168.56.0/24", "interface": "vboxnet0", "authorization_note": "My own lab."}).json()
    content = (FIXTURES / "openvas_handwritten.xml").read_bytes()
    padded = content + b" " * 100_000
    done = api.post(f"/api/live/scopes/{scope['id']}/openvas?name=export.xml", content=padded, headers={"content-type": "application/xml"})
    assert done.status_code == 201, done.text
    assert done.json()["results"] == 3 and done.json()["ignored"] == 1
    elsewhere = api.post(f"/api/live/scopes/{scope['id']}/openvas?name=other.xml", content=content.replace(b"192.168.56.102", b"10.1.1.1"), headers={"content-type": "application/xml"})
    assert elsewhere.status_code == 422
    assert api.post("/api/demo/scopes/1/openvas?name=a.xml", content=content, headers={"content-type": "application/xml"}).status_code == 400


def test_evaluation_is_reported_only_when_it_was_measured(api, monkeypatch, tmp_path):
    from netsentinel.api import traffic

    monkeypatch.setattr(traffic, "EVALUATION", tmp_path / "results.json")
    assert api.get("/api/evaluation").json() == {"measured": False}
    (tmp_path / "results.json").write_text('{"seeds": 10}')
    assert api.get("/api/evaluation").json() == {"measured": True, "seeds": 10, "posthoc": None, "holdout": None}
    (tmp_path / "results.json").write_text("{")
    assert api.get("/api/evaluation").status_code == 500
