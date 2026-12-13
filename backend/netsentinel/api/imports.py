import hashlib
import ipaddress

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import select

from .. import audit, views
from ..db import iso
from ..intel import openvas
from ..models import ImportedReport, Scan, Scope
from ..security import MAX_REPORT_BYTES
from .routes import Space, database, require

router = APIRouter(prefix="/api")


def store(db, scope_id: int, name: str, content: bytes) -> dict:
    with db.session() as session:
        scope = require(session, Scope, scope_id)

        def refuse(reason: str):
            audit.record(session, "report.import", "refused", name, reason=reason)
            raise HTTPException(422, reason)

        try:
            results, unusable, export = openvas.parse(content)
        except openvas.ReportError as error:
            refuse(str(error))
        network = ipaddress.IPv4Network(scope.cidr)
        inside = [r for r in results if ipaddress.IPv4Address(r["host"]) in network]
        if not inside:
            refuse(f"None of the results are for a host inside {scope.cidr}.")
        record = ImportedReport(
            scope_id=scope.id, name=name, sha256=hashlib.sha256(content).hexdigest(),
            results={"items": inside, "export": export}, ignored=unusable + len(results) - len(inside),
        )
        session.add(record)
        session.commit()
        audit.record(session, "report.import", "accepted", name, sha256=record.sha256, results=len(inside), ignored=record.ignored)
        return {"id": record.id, "results": len(inside), "ignored": record.ignored}


@router.post("/{space}/scopes/{scope_id}/openvas", status_code=201)
async def upload_report(request: Request, space: Space, scope_id: int, name: str = Query(min_length=1, max_length=120, pattern=r"^[\w .()-]+$")):
    if space == "demo":
        raise HTTPException(400, "The demo holds no imported reports. Import into the live workspace.")
    content = bytearray()
    async for chunk in request.stream():
        content += chunk
        if len(content) > MAX_REPORT_BYTES:
            raise HTTPException(413, "The report is larger than the import limit.")
    return await run_in_threadpool(store, database(request, space), scope_id, name, bytes(content))


@router.get("/{space}/scopes/{scope_id}/openvas")
def imported_reports(request: Request, space: Space, scope_id: int, scan_id: int):
    with database(request, space).session() as session:
        require(session, Scope, scope_id)
        scan = require(session, Scan, scan_id)
        if scan.scope_id != scope_id:
            raise HTTPException(422, "That scan belongs to another scope.")
        findings = views.scan_detail(session, scan)["findings"]
        query = select(ImportedReport).where(ImportedReport.scope_id == scope_id).order_by(ImportedReport.id.desc())
        return [
            {
                "id": r.id, "name": r.name, "sha256": r.sha256, "imported_at": iso(r.created_at), "ignored": r.ignored,
                "export": r.results["export"],
                "results": sorted(r.results["items"], key=lambda x: (-(x["severity"] or 0), x["host"], x["port"] or 0, x["name"])),
                "comparison": openvas.compare(r.results["items"], findings),
            }
            for r in session.scalars(query)
        ]


@router.delete("/{space}/openvas/{report_id}")
def delete_report(request: Request, space: Space, report_id: int):
    if space == "demo":
        raise HTTPException(400, "The demo holds no imported reports.")
    with database(request, space).session() as session:
        record = require(session, ImportedReport, report_id)
        name = record.name
        session.delete(record)
        session.commit()
        audit.record(session, "report.delete", "accepted", name)
        return {"deleted": report_id}
