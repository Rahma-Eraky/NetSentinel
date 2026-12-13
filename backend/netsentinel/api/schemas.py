from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class ScopeCreate(Strict):
    name: str = Field(min_length=1, max_length=80)
    cidr: str = Field(max_length=18)
    interface: str = Field(max_length=15)
    authorization_note: str = Field(min_length=10, max_length=500)


class ScanCreate(Strict):
    scope_id: int
    profile: Literal["discovery", "quick", "standard", "full", "os", "udp"]
    targets: list[str] = Field(default_factory=list, max_length=256)
    confirm_cidr: str = Field(max_length=18)
    authorized: bool
    isolation_confirmed: bool
    lookup_cves: bool = True


class AssetUpdate(Strict):
    label: str | None = Field(default=None, max_length=60)
    importance: int | None = Field(default=None, ge=1, le=3)


class EventUpdate(Strict):
    acknowledged: bool
