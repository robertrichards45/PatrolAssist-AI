"""Shared types for all adapters."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date


@dataclass
class Provision:
    citation: str
    title: str
    text: str
    effective_date: date | None = None
    legal_status: str = "in_effect"
    release_point: str = ""
    source_url: str = ""


class AdapterError(ValueError):
    pass
