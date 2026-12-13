import os

import uvicorn

from .config import Settings
from .main import create_app


def main() -> None:
    if hasattr(os, "geteuid") and os.geteuid() == 0:
        raise SystemExit("Do not run NetSentinel as root.")
    settings = Settings.from_env()
    app = create_app(settings)
    print(f"\nNetSentinel is at http://{settings.host}:{settings.port}/#token={settings.token}\n", flush=True)
    uvicorn.run(app, host=settings.host, port=settings.port, log_level="warning")


main()
