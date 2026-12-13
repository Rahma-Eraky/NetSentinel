import json

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import select

from .. import audit
from ..config import ROOT
from ..models import Capture
from ..security import MAX_CAPTURE_BYTES
from ..traffic import anomaly, service
from ..traffic.decode import CaptureError
from .routes import Space, database, require

router = APIRouter(prefix="/api")
EVALUATION = ROOT / "docs" / "evaluation" / "results.json"


@router.get("/evaluation")
def evaluation():
    if not EVALUATION.is_file():
        return {"measured": False}
    try:
        later = EVALUATION.with_name("posthoc.json")
        checks = json.loads(later.read_text()) if later.is_file() else None
        second = EVALUATION.parent / "v2" / "holdout.json"
        holdout = json.loads(second.read_text())["midpoint (primary)"] if second.is_file() else None
        return {"measured": True, **json.loads(EVALUATION.read_text()), "posthoc": checks, "holdout": holdout}
    except (OSError, ValueError):
        raise HTTPException(500, "The recorded evaluation results could not be read.") from None


@router.get("/{space}/captures")
def list_captures(request: Request, space: Space):
    with database(request, space).session() as session:
        return [service.brief(c) for c in session.scalars(select(Capture).order_by(Capture.id.desc()))]


def store(db, name: str, content: bytes) -> dict:
    with db.session() as session:
        try:
            capture = service.build(name, content)
        except CaptureError as error:
            audit.record(session, "capture.import", "refused", name, reason=str(error))
            raise HTTPException(422, str(error)) from None
        session.add(capture)
        session.commit()
        audit.record(session, "capture.import", "accepted", name, sha256=capture.sha256, packets=capture.summary["packets"])
        return service.brief(capture)


@router.post("/{space}/captures", status_code=201)
async def upload_capture(request: Request, space: Space, name: str = Query(min_length=1, max_length=120, pattern=r"^[\w .()-]+$")):
    if space == "demo":
        raise HTTPException(400, "Demo captures are fixed. Import into the live workspace.")
    content = bytearray()
    async for chunk in request.stream():
        content += chunk
        if len(content) > MAX_CAPTURE_BYTES:
            raise HTTPException(413, "The capture is larger than the import limit.")
    return await run_in_threadpool(store, database(request, space), name, bytes(content))


@router.get("/{space}/captures/{capture_id}")
def get_capture(request: Request, space: Space, capture_id: int):
    with database(request, space).session() as session:
        return service.detail(session, require(session, Capture, capture_id))


@router.delete("/{space}/captures/{capture_id}")
def delete_capture(request: Request, space: Space, capture_id: int):
    if space == "demo":
        raise HTTPException(400, "Demo captures are fixed.")
    with database(request, space).session() as session:
        capture = require(session, Capture, capture_id)
        name = capture.name
        session.delete(capture)
        session.commit()
        audit.record(session, "capture.delete", "accepted", name)
        return {"deleted": capture_id}


@router.get("/{space}/captures/{capture_id}/anomalies")
def anomalies(request: Request, space: Space, capture_id: int, baseline: int):
    with database(request, space).session() as session:
        capture, reference = require(session, Capture, capture_id), require(session, Capture, baseline)
        if capture.id == reference.id:
            raise HTTPException(422, "Choose a different capture as the baseline.")
        try:
            profile = anomaly.Profile(reference.windows)
        except anomaly.NotEnoughBaseline as error:
            raise HTTPException(422, str(error)) from None
        return {
            "baseline": service.brief(reference),
            "baseline_windows": profile.baseline_windows,
            "baseline_detections": len(reference.summary["detections"]),
            "window_seconds": anomaly.WINDOW_SECONDS,
            "rule_limits": anomaly.RULE_LIMITS,
            "windows": profile.score(capture.windows),
        }
