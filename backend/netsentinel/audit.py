from sqlalchemy.orm import Session

from .models import AuditEntry


def record(session: Session, action: str, outcome: str, target: str = "", **detail) -> None:
    session.add(AuditEntry(action=action, outcome=outcome, target=target[:500], detail=detail))
    session.commit()
