import logging
import threading

from sqlalchemy import select

from .db import Database, utcnow
from .models import Scan

log = logging.getLogger("netsentinel")


class JobBusy(RuntimeError):
    pass


class JobManager:
    def __init__(self, database: Database, engine):
        self.database = database
        self.engine = engine
        self.lock = threading.Lock()
        self.thread: threading.Thread | None = None
        self.stop = threading.Event()
        self.current: int | None = None
        self.recover()

    def recover(self) -> None:
        with self.database.session() as session:
            for scan in session.scalars(select(Scan).where(Scan.status.in_(("queued", "running")))):
                scan.status, scan.phase = "failed", "Failed"
                scan.error, scan.finished_at = "NetSentinel stopped while this scan was running.", utcnow()
            session.commit()

    @property
    def busy(self) -> bool:
        return self.thread is not None and self.thread.is_alive()

    def start(self, create_scan, lookup_cves: bool) -> int:
        with self.lock:
            if self.busy:
                raise JobBusy("A scan is already running. Wait for it or cancel it.")
            scan_id = create_scan()
            self.stop = threading.Event()
            self.current = scan_id
            self.thread = threading.Thread(target=self._run, args=(scan_id, self.stop, lookup_cves), daemon=True)
            self.thread.start()
            return scan_id

    def _run(self, scan_id: int, stop: threading.Event, lookup_cves: bool) -> None:
        try:
            self.engine.run(scan_id, cancelled=stop.is_set, lookup_cves=lookup_cves)
        except Exception:
            log.exception("Scan %s failed", scan_id)

    def cancel(self, scan_id: int) -> bool:
        if not self.busy or scan_id != self.current:
            return False
        self.stop.set()
        return True

    def wait(self, timeout: float = 30) -> None:
        if self.thread:
            self.thread.join(timeout)
