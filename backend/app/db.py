from __future__ import annotations

import os

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker


class Base(DeclarativeBase):
    pass


def database_url() -> str:
    # Development default is a local SQLite file. Production sets PATROLASSIST_DATABASE_URL
    # to PatrolAssist's OWN PostgreSQL instance (never the MCPD database).
    return os.environ.get("PATROLASSIST_DATABASE_URL", "sqlite:///./patrolassist_dev.db")


def make_engine(url: str | None = None):
    url = url or database_url()
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    # Railway and most hosts hand out plain postgresql:// URLs, which SQLAlchemy maps to psycopg2.
    # This server ships psycopg 3 (requirements.txt), so name that driver explicitly.
    if url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    kwargs = {"connect_args": {"check_same_thread": False}} if url.startswith("sqlite") else {}
    return create_engine(url, **kwargs)


def make_session_factory(engine):
    return sessionmaker(bind=engine, expire_on_commit=False)
