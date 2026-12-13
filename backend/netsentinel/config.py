import os
import secrets
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def load_env_file(path: Path) -> None:
    if not path.is_file():
        return
    for line in path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


@dataclass
class Settings:
    data_dir: Path = ROOT / "data"
    host: str = "127.0.0.1"
    port: int = 8765
    allowed_interfaces: tuple[str, ...] = ("vboxnet0",)
    min_prefix: int = 24
    host_timeout_seconds: int = 300
    max_rate: int = 500
    ping_concurrency: int = 32
    nvd_api_key: str | None = None
    helper_path: str = "/usr/local/libexec/netsentinel-helper"
    token: str = field(default="", repr=False)

    @classmethod
    def from_env(cls) -> "Settings":
        load_env_file(ROOT / ".env")
        env = os.environ.get
        settings = cls()
        if env("NETSENTINEL_DATA_DIR"):
            settings.data_dir = Path(env("NETSENTINEL_DATA_DIR"))
        settings.port = int(env("NETSENTINEL_PORT", settings.port))
        interfaces = env("NETSENTINEL_INTERFACES")
        if interfaces:
            settings.allowed_interfaces = tuple(i.strip() for i in interfaces.split(",") if i.strip())
        settings.nvd_api_key = env("NVD_API_KEY") or None
        return settings

    def ensure_token(self) -> str:
        if self.token:
            return self.token
        self.data_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
        path = self.data_dir / "token"
        if path.is_file():
            self.token = path.read_text().strip()
        if not self.token:
            self.token = secrets.token_urlsafe(32)
            descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
            with os.fdopen(descriptor, "w") as handle:
                handle.write(self.token)
        return self.token
