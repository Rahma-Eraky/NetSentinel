import pytest

from netsentinel.intel import openvas
from tests.conftest import FIXTURES

CONTENT = (FIXTURES / "openvas_handwritten.xml").read_bytes()


def test_reads_current_and_older_result_layouts():
    results, unusable, export = openvas.parse(CONTENT)
    assert unusable == 0 and len(results) == 4
    first, general, old = results[:3]
    assert (first["host"], first["port"], first["cves"], first["qod"], first["severity"]) == ("192.168.56.102", 21, ["CVE-2011-2523"], 99, 9.8)
    assert first["solution"] == "Reinstall from a trusted source."
    assert general["port"] is None and general["cves"] == []
    assert old["cves"] == ["CVE-2012-1823", "CVE-2012-2311"] and old["severity"] is None


@pytest.mark.parametrize("content", [
    b"not xml",
    b"<nmaprun/>",
    b"<report/>",
    b'<?xml version="1.0"?><!DOCTYPE r [<!ENTITY a "b">]><report><result>&a;</result></report>',
])
def test_refuses_other_files_and_entity_tricks(content):
    with pytest.raises(openvas.ReportError):
        openvas.parse(content)


def test_comparison_separates_agreement_from_disagreement():
    results, _, _ = openvas.parse(CONTENT)
    ours = [
        {"ip": "192.168.56.102", "cve_id": "CVE-2011-2523", "grade": "version_match"},
        {"ip": "192.168.56.102", "cve_id": "CVE-2015-5477", "grade": "version_match"},
        {"ip": "192.168.56.102", "cve_id": None, "grade": "confirmed"},
    ]
    outcome = openvas.compare(results[:3], ours)
    assert [x["cve"] for x in outcome["both"]] == ["CVE-2011-2523"]
    assert [x["cve"] for x in outcome["openvas_only"]] == ["CVE-2012-1823", "CVE-2012-2311"]
    assert [x["cve"] for x in outcome["netsentinel_only"]] == ["CVE-2015-5477"]
    assert outcome["openvas_without_cve"] == 1 and outcome["netsentinel_checks"] == 1


def test_results_nested_in_detection_details_are_not_counted():
    nested = CONTENT.replace(b"<threat>High</threat>", b'<detection><result id="d"><details/></result></detection><threat>High</threat>')
    results, unusable, _ = openvas.parse(nested)
    assert len(results) == 4 and unusable == 0


def test_the_export_filter_is_reported():
    filtered = CONTENT.replace(b"<results>", b"<filters><term>levels=chml min_qod=70 rows=1000</term></filters><result_count>73<full>724</full><filtered>4</filtered></result_count><results>")
    assert openvas.parse(filtered)[2] == {"total": 724, "exported": 4, "min_qod": 70}
    assert openvas.parse(CONTENT)[2] == {"total": None, "exported": None, "min_qod": None}
