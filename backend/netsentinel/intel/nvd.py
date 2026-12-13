import threading
import time
from collections import deque
from datetime import timedelta

import httpx

from ..db import Database, iso, utcnow
from ..models import CacheEntry

ENDPOINT = "https://services.nvd.nist.gov/rest/json/cves/2.0"
PAGE_SIZE = 200
MAX_PAGES = 5
FRESH_FOR = timedelta(hours=24)


class IntelUnavailable(RuntimeError):
    pass


class RateLimiter:
    def __init__(self, limit: int, window: float = 30.0, clock=time.monotonic, sleep=time.sleep):
        self.limit, self.window, self.clock, self.sleep = limit, window, clock, sleep
        self.calls: deque[float] = deque()
        self.lock = threading.Lock()

    def wait(self) -> None:
        with self.lock:
            now = self.clock()
            while self.calls and now - self.calls[0] >= self.window:
                self.calls.popleft()
            if len(self.calls) >= self.limit:
                self.sleep(self.window - (now - self.calls[0]))
                self.calls.popleft()
            self.calls.append(self.clock())


def slim(cve: dict) -> dict:
    description = next((d["value"] for d in cve.get("descriptions", []) if d.get("lang") == "en"), "")
    return {
        "id": cve.get("id"),
        "status": cve.get("vulnStatus"),
        "published": cve.get("published"),
        "description": description[:2000],
        "metrics": cve.get("metrics", {}),
        "configurations": cve.get("configurations", []),
        "references": [r["url"] for r in cve.get("references", []) if str(r.get("url", "")).startswith(("http://", "https://"))][:8],
        "kev_added": cve.get("cisaExploitAdd"),
    }


class NvdClient:
    def __init__(self, database: Database, api_key: str | None = None, client: httpx.Client | None = None, limiter=None, sleep=time.sleep):
        self.database = database
        self.api_key = api_key
        self.client = client or httpx.Client(timeout=30, headers={"User-Agent": "NetSentinel/0.1"})
        self.limiter = limiter or RateLimiter(45 if api_key else 5)
        self.sleep = sleep

    def request(self, params: dict) -> dict:
        headers = {"apiKey": self.api_key} if self.api_key else {}
        last = "no response"
        for attempt in range(3):
            self.limiter.wait()
            try:
                response = self.client.get(ENDPOINT, params=params, headers=headers)
                if response.status_code == 200:
                    return response.json()
                last = f"HTTP {response.status_code}"
                if response.status_code not in (403, 429, 500, 502, 503, 504):
                    break
            except (httpx.HTTPError, ValueError) as error:
                last = type(error).__name__
            if attempt < 2:
                self.sleep(6 * (attempt + 1))
        raise IntelUnavailable(f"NVD lookup failed ({last}).")

    def fetch(self, match_string: str) -> list[dict]:
        records: list[dict] = []
        for page in range(MAX_PAGES):
            body = self.request({"virtualMatchString": match_string, "resultsPerPage": PAGE_SIZE, "startIndex": page * PAGE_SIZE})
            records += [slim(item["cve"]) for item in body.get("vulnerabilities", [])]
            if len(records) >= body.get("totalResults", 0):
                return records
        raise IntelUnavailable(f"NVD returned more than {MAX_PAGES * PAGE_SIZE} records for {match_string}.")

    def lookup(self, match_string: str) -> dict:
        key = f"nvd:{match_string}"
        with self.database.session() as session:
            entry = session.get(CacheEntry, key)
            if entry and utcnow() - entry.fetched_at < FRESH_FOR:
                return {"records": entry.payload["records"], "fetched_at": iso(entry.fetched_at), "stale": False}
        try:
            records = self.fetch(match_string)
        except IntelUnavailable:
            if entry:
                return {"records": entry.payload["records"], "fetched_at": iso(entry.fetched_at), "stale": True}
            raise
        with self.database.session() as session:
            session.merge(CacheEntry(key=key, fetched_at=utcnow(), payload={"records": records}))
            session.commit()
        return {"records": records, "fetched_at": iso(utcnow()), "stale": False}


class RecordedIntel:
    def __init__(self, recorded: dict[str, list[dict]], fetched_at: str):
        self.recorded = recorded
        self.fetched_at = fetched_at

    def lookup(self, match_string: str) -> dict:
        if match_string not in self.recorded:
            raise IntelUnavailable("Not part of the recorded demonstration data.")
        return {"records": self.recorded[match_string], "fetched_at": self.fetched_at, "stale": False}
