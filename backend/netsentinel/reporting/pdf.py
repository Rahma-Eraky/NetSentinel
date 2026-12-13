import io
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import CondPageBreak, KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

INK = colors.HexColor("#1B1F22")
RULE = colors.HexColor("#9AA4A8")
TEAL = colors.HexColor("#14615C")
MAX_DETAILED_FINDINGS = 150

base = getSampleStyleSheet()
TITLE = ParagraphStyle("title", parent=base["Title"], fontName="Helvetica-Bold", fontSize=20, textColor=INK, alignment=0, spaceAfter=4)
HEADING = ParagraphStyle("heading", parent=base["Heading2"], fontName="Helvetica-Bold", fontSize=13, textColor=TEAL, spaceBefore=12, spaceAfter=6, keepWithNext=1)
SUB = ParagraphStyle("sub", parent=base["Heading3"], fontName="Helvetica-Bold", fontSize=10.5, textColor=INK, spaceBefore=8, spaceAfter=3)
BODY = ParagraphStyle("body", parent=base["BodyText"], fontSize=9, leading=12.5, textColor=INK)
SMALL = ParagraphStyle("small", parent=BODY, fontSize=7.8, leading=10)
MONO = ParagraphStyle("mono", parent=SMALL, fontName="Courier")


def text(value) -> str:
    cleaned = "-" if value in (None, "") else str(value)
    return escape(cleaned.encode("latin-1", "replace").decode("latin-1"))


def paragraph(value, style=BODY) -> Paragraph:
    return Paragraph(text(value), style)


def table(headers: list[str], rows: list[list], widths: list[float]) -> Table:
    data = [[Paragraph(f"<b>{text(h)}</b>", SMALL) for h in headers]]
    data += [[paragraph(cell, SMALL) for cell in row] for row in rows]
    result = Table(data, colWidths=[w * mm for w in widths], repeatRows=1)
    result.setStyle(
        TableStyle(
            [
                ("LINEBELOW", (0, 0), (-1, 0), 1, INK),
                ("LINEBELOW", (0, 1), (-1, -1), 0.25, RULE),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 3),
                ("RIGHTPADDING", (0, 0), (-1, -1), 3),
            ]
        )
    )
    return result


def finding_block(finding: dict) -> KeepTogether:
    score = "unassessed" if finding["score"] is None else f"{finding['score']:.1f}"
    cvss = "none published" if finding["cvss"] is None else f"{finding['cvss']} ({finding['cvss_source']})"
    where = f"{finding['ip']}" + (f" {finding['protocol']}/{finding['port']}" if finding["port"] else "")
    parts = [
        paragraph(f"{finding['title']}  |  {where}", SUB),
        paragraph(f"Severity {finding['severity']}. Grade {finding['grade'].replace('_', ' ')}. Priority score {score}. CVSS {cvss}." + (" In CISA KEV." if finding["kev"] else "")),
        paragraph(finding["description"]),
        paragraph(f"Why it matters: {finding['why']}" + (f" Affects {', '.join(finding['cia']).lower()}." if finding["cia"] else "")),
        paragraph(f"Remediation: {finding['remediation']}"),
    ]
    parts += [paragraph(f"Evidence, {e['source']}: {e['detail']}", MONO) for e in finding["evidence"]]
    parts += [paragraph(url, MONO) for url in finding["references"][:3]]
    return KeepTogether(parts)


def render(report: dict) -> bytes:
    buffer = io.BytesIO()
    document = SimpleDocTemplate(buffer, pagesize=A4, leftMargin=16 * mm, rightMargin=16 * mm, topMargin=16 * mm, bottomMargin=16 * mm, title="NetSentinel assessment report", author="NetSentinel")
    scope, scan, exposure = report["scope"], report["scan"], report["exposure"]
    story = [paragraph("Network assessment report", TITLE), paragraph(f"{report['data_kind'].capitalize()}. Generated {report['generated_at']}.")]
    story += [paragraph("Scope and authorisation", HEADING)]
    story.append(
        table(
            ["Item", "Value"],
            [
                ["Scope", f"{scope['name']}: {scope['cidr']} on {scope['interface']}"],
                ["Authorisation", scope["authorization_note"]],
                ["Scan", f"#{scan['id']}, profile {scan['profile']}, status {scan['status']}"],
                ["Started and finished", f"{scan['started_at']} to {scan['finished_at']} ({scan['duration_seconds'] or 0:.0f} s)"],
                ["Sensor", f"{report['sensor'].get('ip')} on {report['sensor'].get('interface')}"],
            ],
            [42, 136],
        )
    )
    severities = ", ".join(f"{v} {k}" for k, v in exposure["severities"].items() if v) or "none"
    story += [paragraph("Summary", HEADING), paragraph(f"Devices observed: {exposure['hosts']}. Enumerated: {exposure['enumerated']}. Open ports: {exposure['open_ports']}. Findings: {exposure['findings']} ({severities}).")]
    story += [paragraph("Methodology", HEADING)] + [paragraph(step) for step in report["methodology"]]
    story += [paragraph("Evidence grades", HEADING), table(["Grade", "Meaning"], [[k.replace("_", " "), v] for k, v in report["evidence_grades"].items()], [32, 146])]
    story.append(paragraph("Discovered assets", HEADING))
    story.append(
        table(
            ["Address", "MAC and vendor", "Found by", "Open ports", "Risk"],
            [
                [
                    f"{a['ip']} {a['label'] or a['hostname'] or ''}",
                    f"{a['mac'] or 'not observed'} {a['vendor'] or ''}",
                    ", ".join(m.upper() for m, r in a["methods"].items() if r.get("responded")),
                    ", ".join(a["open_ports"]) or ("none" if a["enumerated"] else "not enumerated"),
                    a["risk"]["level"],
                ]
                for a in report["assets"]
            ],
            [32, 44, 24, 58, 20],
        )
    )
    findings = report["findings"]
    story += [CondPageBreak(75 * mm), paragraph("Findings in priority order", HEADING)]
    if not findings:
        story.append(paragraph("No findings were produced for the ports and checks covered. This is not proof that the hosts are free of weaknesses."))
    story += [finding_block(f) for f in findings[:MAX_DETAILED_FINDINGS]]
    if len(findings) > MAX_DETAILED_FINDINGS:
        story.append(paragraph(f"{len(findings) - MAX_DETAILED_FINDINGS} further lower-priority findings are listed in the JSON report."))
    story.append(paragraph("Changes since the previous scan", HEADING))
    if report["changes"]:
        story.append(table(["Level", "Change"], [[c["level"], c["title"]] for c in report["changes"]], [24, 154]))
    else:
        story.append(paragraph("No changes recorded."))
    if "comparison" in report:
        comparison = report["comparison"]
        before, after = comparison["before"], comparison["after"]
        story.append(paragraph(f"Before and after: scan #{before['id']} against scan #{after['id']}", HEADING))
        story.append(
            table(
                ["Measure", "Before", "After"],
                [[label, before["exposure"][key], after["exposure"][key]] for label, key in (("Devices", "hosts"), ("Open ports", "open_ports"), ("Findings", "findings"))],
                [60, 40, 40],
            )
        )
        for label, key in (("Resolved", "resolved"), ("Introduced", "introduced"), ("Not rechecked", "unverified")):
            titles = [f"{f['ip']}: {f['title']}" for f in comparison[key]]
            story.append(paragraph(f"{label}: {len(titles)}", SUB))
            story += [paragraph(t, SMALL) for t in titles[:60]]
    if report["scanner_output"]:
        story.append(paragraph("Raw scanner output", HEADING))
        story += [paragraph(f"{o['ip']}  {o['size']} bytes  SHA-256 {o['sha256']}", MONO) for o in report["scanner_output"]]
    unmatched = report["coverage"].get("unmatched", []) + report["coverage"].get("failed", [])
    story.append(paragraph("Coverage gaps and limitations", HEADING))
    story += [paragraph(f"{u['where']} {u['software']}: {u['reason']}", SMALL) for u in unmatched]
    if not report["coverage"].get("enabled"):
        story.append(paragraph("Vulnerability lookup was not enabled for this scan."))
    story += [paragraph(w, SMALL) for w in scan["warnings"]]
    story += [paragraph(item) for item in report["limitations"]]
    story.append(Spacer(1, 6 * mm))
    document.build(story)
    return buffer.getvalue()
