import httpx
import pytest

from netsentinel.analysis import matching, risk
from netsentinel.intel.cpe import Product, distribution_packaged, products_from, split_version
from netsentinel.intel.nvd import IntelUnavailable, NvdClient, RateLimiter


@pytest.mark.parametrize(
    "text,expected",
    [("2.3.4", ("2.3.4", None)), ("4.7p1 Debian 8ubuntu1", ("4.7", "p1")), ("9.9p1", ("9.9", "p1")),
     ("3.X - 4.X", (None, None)), ("", (None, None)), (None, (None, None)), ("unknown", (None, None))],
)
def test_only_concrete_versions_are_used(text, expected):
    assert split_version(text) == expected


def test_builds_match_strings_and_applies_aliases():
    strings = [p.match_string() for p in products_from(["cpe:/a:vsftpd:vsftpd:2.3.4", "cpe:/o:linux:linux_kernel"], None)]
    assert strings == ["cpe:2.3:a:vsftpd_project:vsftpd:2.3.4", "cpe:2.3:a:beasts:vsftpd:2.3.4"]
    assert products_from(["cpe:/a:openbsd:openssh:4.7p1"], None)[0].match_string().endswith(":openssh:4.7:p1")
    assert products_from(["cpe:/a:bad vendor:x:1"], None) == []
    assert distribution_packaged("4.7p1 Debian 8ubuntu1") and not distribution_packaged("2.3.4", None)


@pytest.mark.parametrize("left,right,expected", [("2.2.8", "2.2.34", -1), ("2.4", "2.4.0", 0), ("1.3.1a", "1.3.1", 1), ("2.0rc1", "2.0", -1), ("10.0", "9.9", 1)])
def test_version_ordering(left, right, expected):
    assert matching.compare_versions(left, right) == expected


def cve(entry, operator=None, other=None):
    nodes = [{"cpeMatch": [{"vulnerable": True, **entry}]}]
    if other:
        nodes.append({"cpeMatch": [{"vulnerable": False, "criteria": other}]})
    return {"configurations": [{"operator": operator, "nodes": nodes}]}


APACHE = Product("apache", "http_server", "2.2.8")
ANY = "cpe:2.3:a:apache:http_server:*:*:*:*:*:*:*:*"


def test_version_ranges_and_exactness():
    inside = matching.applicability(cve({"criteria": ANY, "versionStartIncluding": "2.2.0", "versionEndExcluding": "2.2.34"}), APACHE)
    assert inside.exact and inside.fixed_in == "2.2.34"
    assert matching.applicability(cve({"criteria": ANY, "versionEndExcluding": "2.2.8"}), APACHE) is None
    assert not matching.applicability(cve({"criteria": ANY}), APACHE).exact
    assert matching.applicability(cve({"criteria": ANY.replace("apache:http_server", "nginx:nginx")}), APACHE) is None


def test_platform_conditions_are_surfaced():
    record = cve({"criteria": ANY.replace(":*", ":2.2.8", 1)}, "AND", "cpe:2.3:o:microsoft:windows:-:*:*:*:*:*:*:*")
    assert matching.applicability(record, APACHE).condition == "windows"


def test_cvss_source_is_labelled_and_missing_scores_stay_missing():
    record = {"metrics": {"cvssMetricV31": [{"type": "Secondary", "source": "vendor@example.org", "cvssData": {"baseScore": 7.0, "version": "3.1", "vectorString": "CVSS:3.1/C:H/I:N/A:L"}}]}}
    metric = matching.choose_metric(record)
    assert metric["source"].startswith("CNA or ADP") and matching.cia_from_vector(metric["vector"]) == ["Confidentiality", "Availability"]
    assert matching.choose_metric({})["score"] is None


def test_risk_score_is_explained_and_bounded():
    value, parts = risk.score(9.8, "NVD, CVSS 3.1", "confirmed", True, 3)
    assert value == 10.0 and len(parts) == 4
    assert risk.score(9.8, "x", "possible", False, 2)[0] == 5.4
    assert risk.score(None, "x", "version_match", False, 2)[0] is None
    assert risk.band(None) == "unassessed" and risk.band(9.0) == "critical" and risk.band(3.9) == "low"


def body(ids, total=None):
    return {"totalResults": total if total is not None else len(ids), "vulnerabilities": [{"cve": {"id": i, "descriptions": [{"lang": "en", "value": "d"}]}} for i in ids]}


def client_for(database, handler, key=None):
    return NvdClient(database, key, httpx.Client(transport=httpx.MockTransport(handler)), RateLimiter(100), sleep=lambda s: None)


def test_lookup_caches_and_sends_the_key_as_a_header(database):
    calls = []

    def handler(request):
        calls.append(request)
        return httpx.Response(200, json=body(["CVE-2011-2523"]))

    client = client_for(database, handler, "secret-key")
    assert client.lookup("cpe:x")["records"][0]["id"] == "CVE-2011-2523"
    client.lookup("cpe:x")
    assert len(calls) == 1 and calls[0].headers["apiKey"] == "secret-key" and "secret-key" not in str(calls[0].url)


def test_rate_limit_replies_are_retried(database):
    replies = iter([httpx.Response(429), httpx.Response(503), httpx.Response(200, json=body(["CVE-1"]))])
    assert client_for(database, lambda r: next(replies)).lookup("cpe:x")["records"][0]["id"] == "CVE-1"


def test_failure_without_cache_raises_and_with_cache_is_marked_stale(database, monkeypatch):
    client = client_for(database, lambda r: httpx.Response(503))
    with pytest.raises(IntelUnavailable):
        client.lookup("cpe:y")
    good = client_for(database, lambda r: httpx.Response(200, json=body(["CVE-2"])))
    good.lookup("cpe:z")
    monkeypatch.setattr("netsentinel.intel.nvd.FRESH_FOR", -__import__("datetime").timedelta(seconds=1))
    answer = client.lookup("cpe:z")
    assert answer["stale"] and answer["records"][0]["id"] == "CVE-2"


def test_results_are_paged(database):
    def handler(request):
        start = int(request.url.params["startIndex"])
        return httpx.Response(200, json=body([f"CVE-{start}"], total=2))

    assert len(client_for(database, handler).lookup("cpe:x")["records"]) == 2


def test_rate_limiter_waits_for_the_window():
    now, slept = [0.0], []

    def sleep(seconds):
        slept.append(seconds)
        now[0] += seconds

    limiter = RateLimiter(5, 30, clock=lambda: now[0], sleep=sleep)
    for _ in range(6):
        limiter.wait()
    assert slept == [30.0]


def test_distribution_revisions_do_not_hide_the_upstream_version():
    assert split_version("5.0.51a-3ubuntu5") == ("5.0.51a", None)
    product = products_from(["cpe:/a:mysql:mysql:5.0.51a-3ubuntu5"], "5.0.51a-3ubuntu5")[0]
    assert product.version == "5.0.51a" and product.reported_range is None


def test_a_version_range_is_remembered_as_imprecise():
    product = products_from(["cpe:/a:postgresql:postgresql:8.3"], "8.3.0 - 8.3.7")[0]
    assert product.version == "8.3" and product.reported_range == "8.3.0 - 8.3.7"
