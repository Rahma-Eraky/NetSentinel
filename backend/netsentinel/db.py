from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker


class Base(DeclarativeBase):
    pass


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def iso(value: datetime | None) -> str | None:
    return value.isoformat(timespec="seconds") + "Z" if value else None


class Database:
    def __init__(self, path: Path):
        from . import models

        path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        self.path = path
        self.engine = create_engine(f"sqlite:///{path}", connect_args={"check_same_thread": False, "timeout": 15})
        event.listen(self.engine, "connect", self._configure)
        Base.metadata.create_all(self.engine)
        path.chmod(0o600)
        self.factory = sessionmaker(self.engine, expire_on_commit=False)
        self.models = models

    @staticmethod
    def _configure(connection, _record) -> None:
        cursor = connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.close()

    def session(self) -> Session:
        return self.factory()

    def dispose(self) -> None:
        self.engine.dispose()
