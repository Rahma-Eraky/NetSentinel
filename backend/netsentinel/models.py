from datetime import datetime

from sqlalchemy import JSON, ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base, utcnow


class Scope(Base):
    __tablename__ = "scopes"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str]
    cidr: Mapped[str]
    interface: Mapped[str]
    authorization_note: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(default=utcnow)
    __table_args__ = (UniqueConstraint("cidr", "interface"),)


class Scan(Base):
    __tablename__ = "scans"
    id: Mapped[int] = mapped_column(primary_key=True)
    scope_id: Mapped[int] = mapped_column(ForeignKey("scopes.id"), index=True)
    profile: Mapped[str]
    status: Mapped[str] = mapped_column(default="queued")
    phase: Mapped[str] = mapped_column(default="Waiting to start")
    progress: Mapped[float] = mapped_column(default=0.0)
    targets: Mapped[list] = mapped_column(JSON, default=list)
    methods: Mapped[list] = mapped_column(JSON, default=list)
    privileged: Mapped[bool] = mapped_column(default=False)
    commands: Mapped[list] = mapped_column(JSON, default=list)
    warnings: Mapped[list] = mapped_column(JSON, default=list)
    sensor: Mapped[dict] = mapped_column(JSON, default=dict)
    error: Mapped[str | None]
    created_at: Mapped[datetime] = mapped_column(default=utcnow)
    started_at: Mapped[datetime | None]
    finished_at: Mapped[datetime | None]
    hosts: Mapped[list["HostObservation"]] = relationship(back_populates="scan", cascade="all, delete-orphan")
    findings: Mapped[list["Finding"]] = relationship(cascade="all, delete-orphan")


class Asset(Base):
    __tablename__ = "assets"
    id: Mapped[int] = mapped_column(primary_key=True)
    scope_id: Mapped[int] = mapped_column(ForeignKey("scopes.id"), index=True)
    ip: Mapped[str]
    mac: Mapped[str | None]
    hostname: Mapped[str | None]
    label: Mapped[str | None]
    importance: Mapped[int] = mapped_column(default=2)
    first_seen: Mapped[datetime] = mapped_column(default=utcnow)
    last_seen: Mapped[datetime] = mapped_column(default=utcnow)


class HostObservation(Base):
    __tablename__ = "host_observations"
    id: Mapped[int] = mapped_column(primary_key=True)
    scan_id: Mapped[int] = mapped_column(ForeignKey("scans.id"), index=True)
    asset_id: Mapped[int] = mapped_column(ForeignKey("assets.id"), index=True)
    ip: Mapped[str]
    mac: Mapped[str | None]
    vendor: Mapped[str | None]
    hostname: Mapped[str | None]
    methods: Mapped[dict] = mapped_column(JSON, default=dict)
    os_matches: Mapped[list] = mapped_column(JSON, default=list)
    enumerated: Mapped[bool] = mapped_column(default=False)
    scanned_ports: Mapped[dict] = mapped_column(JSON, default=dict)
    scripts: Mapped[list] = mapped_column(JSON, default=list)
    scan: Mapped[Scan] = relationship(back_populates="hosts")
    asset: Mapped[Asset] = relationship()
    ports: Mapped[list["PortObservation"]] = relationship(cascade="all, delete-orphan", order_by="PortObservation.port")


class PortObservation(Base):
    __tablename__ = "port_observations"
    id: Mapped[int] = mapped_column(primary_key=True)
    host_id: Mapped[int] = mapped_column(ForeignKey("host_observations.id"), index=True)
    protocol: Mapped[str]
    port: Mapped[int]
    state: Mapped[str]
    reason: Mapped[str] = mapped_column(default="")
    service: Mapped[str | None]
    product: Mapped[str | None]
    version: Mapped[str | None]
    extra_info: Mapped[str | None]
    tunnel: Mapped[str | None]
    confidence: Mapped[int | None]
    cpes: Mapped[list] = mapped_column(JSON, default=list)
    scripts: Mapped[list] = mapped_column(JSON, default=list)


class Finding(Base):
    __tablename__ = "findings"
    id: Mapped[int] = mapped_column(primary_key=True)
    scan_id: Mapped[int] = mapped_column(ForeignKey("scans.id"), index=True)
    asset_id: Mapped[int] = mapped_column(ForeignKey("assets.id"), index=True)
    key: Mapped[str]
    kind: Mapped[str]
    grade: Mapped[str]
    title: Mapped[str]
    port: Mapped[int | None]
    protocol: Mapped[str | None]
    cve_id: Mapped[str | None]
    description: Mapped[str]
    why: Mapped[str]
    remediation: Mapped[str]
    cvss: Mapped[float | None]
    cvss_source: Mapped[str | None]
    cvss_vector: Mapped[str | None]
    severity: Mapped[str]
    kev: Mapped[bool] = mapped_column(default=False)
    score: Mapped[float | None]
    score_parts: Mapped[list] = mapped_column(JSON, default=list)
    references: Mapped[list] = mapped_column(JSON, default=list)
    cia: Mapped[list] = mapped_column(JSON, default=list)
    evidence: Mapped[list] = mapped_column(JSON, default=list)


class ScannerOutput(Base):
    __tablename__ = "scanner_outputs"
    id: Mapped[int] = mapped_column(primary_key=True)
    scan_id: Mapped[int] = mapped_column(ForeignKey("scans.id"), index=True)
    ip: Mapped[str]
    sha256: Mapped[str]
    size: Mapped[int]
    content: Mapped[bytes]


class Capture(Base):
    __tablename__ = "captures"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str]
    sha256: Mapped[str]
    size: Mapped[int]
    synthetic: Mapped[bool] = mapped_column(default=False)
    summary: Mapped[dict] = mapped_column(JSON)
    windows: Mapped[list] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(default=utcnow)


class ImportedReport(Base):
    __tablename__ = "imported_reports"
    id: Mapped[int] = mapped_column(primary_key=True)
    scope_id: Mapped[int] = mapped_column(ForeignKey("scopes.id"), index=True)
    name: Mapped[str]
    sha256: Mapped[str]
    results: Mapped[dict] = mapped_column(JSON, default=dict)
    ignored: Mapped[int] = mapped_column(default=0)
    created_at: Mapped[datetime] = mapped_column(default=utcnow)


class Event(Base):
    __tablename__ = "events"
    id: Mapped[int] = mapped_column(primary_key=True)
    scope_id: Mapped[int] = mapped_column(ForeignKey("scopes.id"), index=True)
    scan_id: Mapped[int] = mapped_column(ForeignKey("scans.id"), index=True)
    previous_scan_id: Mapped[int | None] = mapped_column(ForeignKey("scans.id"))
    asset_id: Mapped[int | None] = mapped_column(ForeignKey("assets.id"))
    kind: Mapped[str]
    level: Mapped[str]
    title: Mapped[str]
    detail: Mapped[dict] = mapped_column(JSON, default=dict)
    acknowledged: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(default=utcnow)


class AuditEntry(Base):
    __tablename__ = "audit_entries"
    id: Mapped[int] = mapped_column(primary_key=True)
    at: Mapped[datetime] = mapped_column(default=utcnow)
    action: Mapped[str]
    target: Mapped[str] = mapped_column(default="")
    outcome: Mapped[str]
    detail: Mapped[dict] = mapped_column(JSON, default=dict)


class CacheEntry(Base):
    __tablename__ = "cache_entries"
    key: Mapped[str] = mapped_column(primary_key=True)
    fetched_at: Mapped[datetime] = mapped_column(default=utcnow)
    payload: Mapped[dict] = mapped_column(JSON)
