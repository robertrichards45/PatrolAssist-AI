"""Seed the jurisdiction and source registries from app/data/*.json (idempotent)."""
from __future__ import annotations

import json
from pathlib import Path

from sqlalchemy.orm import Session

from .models import Jurisdiction, SourceAuthority

DATA_DIR = Path(__file__).parent / "data"


def load_json(name: str):
    return json.loads((DATA_DIR / name).read_text(encoding="utf-8"))


def seed_registries(session: Session) -> None:
    for row in load_json("jurisdictions.json"):
        if session.get(Jurisdiction, row["code"]) is None:
            session.add(Jurisdiction(**row))
    session.flush()
    for row in load_json("sources.json"):
        if session.get(SourceAuthority, row["id"]) is None:
            session.add(SourceAuthority(
                id=row["id"], name=row["name"], url=row["url"], jurisdiction_code=row["jurisdiction"],
                source_type=row["source_type"], access_methods=row["access_methods"], status=row["status"],
                reliability_tier=row["reliability_tier"], notes=row["notes"],
            ))
    session.flush()
