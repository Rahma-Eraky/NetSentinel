from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from . import demo, security
from .api.imports import router as import_router
from .api.routes import router
from .api.traffic import router as traffic_router
from .config import ROOT, Settings
from .db import Database
from .engine import Engine
from .intel.nvd import NvdClient
from .jobs import JobManager


def create_app(settings: Settings | None = None, engine_factory=None) -> FastAPI:
    settings = settings or Settings.from_env()
    databases = {"live": Database(settings.data_dir / "netsentinel.db"), "demo": Database(settings.data_dir / "demo.db")}
    demo.seed(databases["demo"])
    if engine_factory:
        engine = engine_factory(databases["live"], settings)
    else:
        engine = Engine(databases["live"], settings, NvdClient(databases["live"], settings.nvd_api_key))
    app = FastAPI(title="NetSentinel", docs_url=None, redoc_url=None, openapi_url=None)
    app.state.settings = settings
    app.state.databases = databases
    app.state.engine = engine
    app.state.jobs = JobManager(databases["live"], engine)
    security.install(app, settings)
    app.include_router(router)
    app.include_router(traffic_router)
    app.include_router(import_router)
    dist = ROOT / "frontend" / "dist"
    if dist.is_dir():
        app.mount("/", StaticFiles(directory=dist, html=True), name="frontend")
    return app
