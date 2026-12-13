import ipaddress
import os
import shutil
import signal
import subprocess
import time
from contextlib import suppress

from .profiles import Profile

MAX_OUTPUT_BYTES = 20 * 1024 * 1024


class ScannerError(RuntimeError):
    pass


class ScanCancelled(RuntimeError):
    pass


def run_bounded(argv: list[str], timeout: float, cancelled) -> bytes:
    try:
        process = subprocess.Popen(
            argv, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE, start_new_session=True
        )
    except OSError as error:
        raise ScannerError(f"Could not start {argv[0]}: {error.strerror}") from None
    deadline = time.monotonic() + timeout
    while True:
        try:
            output, errors = process.communicate(timeout=0.25)
            break
        except subprocess.TimeoutExpired:
            expired = time.monotonic() > deadline
            if cancelled() or expired:
                stop(process)
                if expired:
                    raise ScannerError(f"Scan stopped after exceeding {int(timeout)} seconds.") from None
                raise ScanCancelled("Cancelled by the analyst.") from None
    if process.returncode != 0:
        message = errors.decode(errors="replace").strip().splitlines()
        raise ScannerError(message[-1][:300] if message else f"Scanner exited with code {process.returncode}.")
    if len(output) > MAX_OUTPUT_BYTES:
        raise ScannerError("Scanner output is larger than the allowed limit.")
    return output


def stop(process: subprocess.Popen) -> None:
    for signum in (signal.SIGTERM, signal.SIGKILL):
        with suppress(ProcessLookupError, PermissionError):
            os.killpg(process.pid, signum)
        try:
            process.communicate(timeout=3)
            return
        except subprocess.TimeoutExpired:
            continue


class Nmap:
    def __init__(self, path: str | None = None, host_timeout: int = 300, max_rate: int = 500):
        self.path = path or shutil.which("nmap")
        self.host_timeout = host_timeout
        self.max_rate = max_rate

    @property
    def available(self) -> bool:
        return self.path is not None

    def command(self, profile: Profile, address: str, interface: str) -> list[str]:
        if profile.nmap_args is None:
            raise ScannerError(f"Profile {profile.key} has no unprivileged Nmap form.")
        target = str(ipaddress.IPv4Address(address))
        return [
            self.path or "nmap",
            *profile.nmap_args,
            "-Pn",
            "-n",
            "--reason",
            "-T3",
            "--max-retries",
            "2",
            "--max-rate",
            str(self.max_rate),
            "--host-timeout",
            f"{self.host_timeout}s",
            "-e",
            interface,
            "-oX",
            "-",
            target,
        ]

    def scan(self, profile: Profile, address: str, interface: str, cancelled) -> tuple[bytes, list[str]]:
        if not self.available:
            raise ScannerError("Nmap is not installed. Discovery still works. Install Nmap to enumerate services.")
        argv = self.command(profile, address, interface)
        return run_bounded(argv, self.host_timeout + 30, cancelled), argv
