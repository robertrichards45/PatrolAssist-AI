"""Seed the jurisdiction and source registries from app/data/*.json (idempotent)."""
from __future__ import annotations

import json
from pathlib import Path

from sqlalchemy.orm import Session

from .models import ContentDependency, Jurisdiction, MonitorJob, SourceAuthority
from sqlalchemy import select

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
    # Links between app content and the laws it relies on (drives update propagation).
    for row in load_json("dependencies.json"):
        exists = session.scalar(select(ContentDependency).where(
            ContentDependency.content_key == row["content_key"],
            ContentDependency.jurisdiction_code == row["jurisdiction_code"],
            ContentDependency.citation == row["citation"]))
        if exists is None:
            session.add(ContentDependency(**row))
    session.flush()
    # Starter monitors (official federal and military law). Sources start as "candidate":
    # the first import lands in the review queue until the owner verifies the source.
    for row in load_json("monitors.json"):
        exists = session.scalar(select(MonitorJob).where(MonitorJob.url == row["url"], MonitorJob.jurisdiction_code == row["jurisdiction"], MonitorJob.title_hint == row["title_hint"]))
        if exists is None:
            session.add(MonitorJob(source_id=row["source_id"], jurisdiction_code=row["jurisdiction"], url=row["url"], adapter=row["adapter"],
                                   title_hint=row["title_hint"], options=row.get("options", {}), interval_minutes=row.get("interval_minutes", 1440),
                                   category=row.get("category", "Legal update")))
    session.flush()
