import getpass
import json
import re
import shutil
import sqlite3
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from fastapi.testclient import TestClient

from netsentinel.config import Settings
from netsentinel.main import create_app
from netsentinel.scanning.profiles import PROFILES

TARGET = ROOT / "frontend" / "hosted"
EXTENSION = re.compile(r"\.(json|pdf|md|xml)$")


def file_for(path: str) -> str:
    route, _, query = path.lstrip("/").partition("?")
    found = EXTENSION.search(route)
    stem, extension = (route[: found.start()], found.group()) if found else (route, ".json")
    suffix = "." + query.replace("=", "-").replace("&", ".") if query else ""
    return f"{stem}{suffix}{extension}"


def copy_database(source: Path, target: Path) -> None:
    original = sqlite3.connect(f"file:{source}?mode=ro", uri=True)
    copy = sqlite3.connect(target)
    with copy:
        original.backup(copy)
    original.close()
    copy.close()


class Exporter:
    def __init__(self, client: TestClient, root: Path):
        self.client = client
        self.root = root
        self.written = 0

    def write(self, name: str, content: bytes) -> None:
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)
        self.written += 1

    def save_json(self, name: str, value) -> None:
        self.write(name, json.dumps(value, separators=(",", ":")).encode())

    def get(self, path: str, allow_refusal: bool = False):
        response = self.client.get(f"/api{path}")
        if response.status_code != 200:
            if not allow_refusal:
                raise SystemExit(f"{path} answered {response.status_code}: {response.text[:200]}")
            self.save_json(file_for(path), {"refused": response.status_code, "detail": response.json()["detail"]})
            return None
        self.write(file_for(path), response.content)
        return response.json() if response.headers["content-type"].startswith("application/json") else None

    def workspace(self, space: str) -> None:
        self.get(f"/{space}/audit")
        self.get(f"/{space}/audit.md")
        scopes = self.get(f"/{space}/scopes")
        self.get(f"/{space}/scans")
        for scope in scopes:
            self.scope(space, scope)
        captures = self.get(f"/{space}/captures")
        for capture in captures:
            self.get(f"/{space}/captures/{capture['id']}")
            for baseline in captures:
                if baseline["id"] != capture["id"]:
                    self.get(f"/{space}/captures/{capture['id']}/anomalies?baseline={baseline['id']}", allow_refusal=True)

    def scope(self, space: str, scope: dict) -> None:
        self.get(f"/{space}/events?scope_id={scope['id']}")
        scans = self.get(f"/{space}/scans?scope_id={scope['id']}")
        completed = sorted((s["id"] for s in scans if s["status"] == "completed"))
        details, importance = {}, {}
        for scan in scans:
            details[scan["id"]] = self.get(f"/{space}/scans/{scan['id']}")
            self.get(f"/{space}/scopes/{scope['id']}/openvas?scan_id={scan['id']}")
        for scan in completed:
            for output in details[scan]["outputs"]:
                self.get(f"/{space}/scans/{scan}/raw/{output['ip']}")
            for suffix in [""] + [f"?compare_to={earlier}" for earlier in completed if earlier < scan]:
                for kind in ("json", "pdf"):
                    self.get(f"/{space}/scans/{scan}/report.{kind}{suffix}")
            for earlier in completed:
                if earlier < scan:
                    self.get(f"/{space}/compare?before={earlier}&after={scan}")
            for host in details[scan]["hosts"]:
                importance[host["asset_id"]] = host["importance"]
        for asset, original in importance.items():
            self.get(f"/{space}/assets/{asset}/history")
            for level in (1, 2, 3):
                self.reweigh(space, asset, level, completed)
            self.client.patch(f"/api/{space}/assets/{asset}", json={"importance": original}).raise_for_status()

    def reweigh(self, space: str, asset: int, level: int, scans: list[int]) -> None:
        self.client.patch(f"/api/{space}/assets/{asset}", json={"importance": level}).raise_for_status()
        changed = {}
        for scan in scans:
            detail = self.client.get(f"/api/{space}/scans/{scan}").json()
            host = next((h for h in detail["hosts"] if h["asset_id"] == asset), None)
            if host:
                findings = {f["id"]: [f["score"], f["score_parts"]] for f in detail["findings"] if f["asset_id"] == asset}
                changed[scan] = {"risk": host["risk"], "findings": findings}
        self.save_json(f"{space}/assets/{asset}/importance-{level}.json", changed)


def refuse_private(root: Path, secrets: list[str]) -> None:
    for path in root.rglob("*"):
        if not path.is_file():
            continue
        content = path.read_bytes()
        if path.suffix == ".pdf":
            content += subprocess.run(["pdftotext", str(path), "-"], capture_output=True, check=True).stdout
        for secret in secrets:
            if secret.lower().encode() in content.lower():
                raise SystemExit(f"Refusing to publish: {path.relative_to(root)} holds private text.")


def main() -> None:
    source = ROOT / "data" / "netsentinel.db"
    if not source.is_file():
        raise SystemExit("No recorded lab database at data/netsentinel.db.")
    with tempfile.TemporaryDirectory() as scratch:
        data = Path(scratch) / "data"
        data.mkdir()
        copy_database(source, data / "netsentinel.db")
        settings = Settings(data_dir=data)
        app = create_app(settings)
        token = settings.ensure_token()
        client = TestClient(app, base_url=f"http://127.0.0.1:{settings.port}", headers={"X-NetSentinel-Token": token})
        output = Path(scratch) / "hosted"
        exporter = Exporter(client, output / "data")
        exporter.get("/evaluation")
        exporter.save_json("status.json", {
            "nmap": False, "helper": {"available": False, "reason": "The hosted demonstration cannot scan."},
            "nvd_api_key": False, "min_prefix": settings.min_prefix, "interfaces": [], "active_scan": None,
            "profiles": [{"key": p.key, "name": p.name, "summary": p.summary, "privileged": p.privileged_mode is not None} for p in PROFILES.values()],
        })
        for space in ("live", "demo"):
            exporter.workspace(space)
        real = ROOT / "data" / "token"
        private = [str(Path.home()), str(ROOT), scratch, token, f"{getpass.getuser()}@", "@gmail.com"]
        if real.is_file():
            private.append(real.read_text().strip())
        refuse_private(output, private)
        shutil.copy(ROOT / "frontend" / "public" / "mark.svg", output / "mark.svg")
        shutil.rmtree(TARGET, ignore_errors=True)
        shutil.copytree(output, TARGET)
        for database in app.state.databases.values():
            database.dispose()
    print(f"Wrote {exporter.written} files to {TARGET.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
