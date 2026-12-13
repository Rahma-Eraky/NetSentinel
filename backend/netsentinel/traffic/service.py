import hashlib

from sqlalchemy import select

from ..db import iso
from ..models import Asset, Capture
from .analyze import summarize
from .decode import read_capture
from .features import windows


def build(name: str, content: bytes, synthetic: bool = False) -> Capture:
    packets, truncated = read_capture(content)
    return Capture(
        name=name, sha256=hashlib.sha256(content).hexdigest(), size=len(content), synthetic=synthetic,
        summary=summarize(packets, truncated), windows=windows(packets),
    )


def brief(capture: Capture) -> dict:
    s = capture.summary
    return {
        "id": capture.id, "name": capture.name, "sha256": capture.sha256, "size": capture.size, "synthetic": capture.synthetic,
        "uploaded_at": iso(capture.created_at), "packets": s["packets"], "duration": s["duration"], "start": s["start"],
        "detections": len(s["detections"]), "windows": len(capture.windows),
    }


def detail(session, capture: Capture) -> dict:
    known = {}
    for asset in session.scalars(select(Asset).order_by(Asset.last_seen)):
        known[asset.ip] = {"asset_id": asset.id, "label": asset.label or asset.hostname, "mac": asset.mac}
    summary = dict(capture.summary)
    summary["endpoints"] = [{**e, "inventory": known.get(e["ip"])} for e in summary["endpoints"]]
    return {**brief(capture), "summary": summary}
