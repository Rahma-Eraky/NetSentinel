import json
import os
import stat
import subprocess
from pathlib import Path

from .nmap import run_bounded

SUDO = "/usr/bin/sudo"


class HelperClient:
    def __init__(self, path: str, timeout: int = 330):
        self.path = Path(path)
        self.timeout = timeout

    def status(self) -> dict:
        if not self.path.is_file():
            return {"available": False, "reason": "The privileged helper is not installed. Unprivileged mode is in use."}
        info = self.path.stat()
        if info.st_uid != 0 or info.st_mode & (stat.S_IWGRP | stat.S_IWOTH):
            return {"available": False, "reason": "The helper is not owned by root or is writable by others."}
        try:
            result = subprocess.run([SUDO, "-n", str(self.path), "check"], capture_output=True, text=True, timeout=10)
            report = json.loads(result.stdout) if result.returncode == 0 else {}
        except (OSError, subprocess.TimeoutExpired, ValueError):
            report = {}
        if not report.get("ready"):
            return {"available": False, "reason": "The helper is installed but cannot run without a password."}
        return {"available": True, "reason": "Privileged helper ready.", "cidr": report["cidr"], "interface": report["interface"]}

    def command(self, mode: str, address: str) -> list[str]:
        return [SUDO, "-n", os.fspath(self.path), mode, address]

    def scan(self, mode: str, address: str, cancelled) -> tuple[bytes, list[str]]:
        argv = self.command(mode, address)
        return run_bounded(argv, self.timeout, cancelled), argv
