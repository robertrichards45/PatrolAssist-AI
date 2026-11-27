"""Hard safeguards that keep PatrolAssist AI away from the original MCPD environment.

These checks run at application startup and in CI. They fail closed: if anything
looks like it points at MCPD infrastructure, the process refuses to start.
See ORIGINAL_MCPD_PROTECTION.md.
"""
from __future__ import annotations

import os
import re

# Substrings that must never appear in a database URL, API base URL, or git remote
# used by this project. Matching is case-insensitive.
FORBIDDEN_MARKERS: tuple[str, ...] = (
    "robertrichards45/mcpd",
    "mcpd.up.railway.app",
    "/mcpd",          # e.g. postgres://...:5432/mcpd  (original database name)
    "mclbpd",
    "cleoc",
)

# Environment variables the original MCPD app reads. If any is set in this
# process, someone has probably copied the MCPD .env into this project.
MCPD_ONLY_ENV_VARS: tuple[str, ...] = ("MCPD_DATABASE_URL",)

WATCHED_ENV_VARS: tuple[str, ...] = (
    "DATABASE_URL",
    "PATROLASSIST_DATABASE_URL",
    "PATROLASSIST_API_BASE_URL",
)


class OriginalMCPDAccessError(RuntimeError):
    """Raised when configuration points at the original MCPD environment."""


def find_forbidden_marker(value: str | None) -> str | None:
    if not value:
        return None
    lowered = value.lower()
    for marker in FORBIDDEN_MARKERS:
        if marker == "/mcpd":
            # Only flag a path segment that is exactly "mcpd" (db name / repo name).
            if re.search(r"/mcpd(?:[/?#]|$)", lowered):
                return marker
            continue
        if marker in lowered:
            return marker
    return None


def assert_not_original_mcpd(env: dict[str, str] | None = None) -> None:
    env = dict(os.environ) if env is None else env
    for name in MCPD_ONLY_ENV_VARS:
        if env.get(name):
            raise OriginalMCPDAccessError(
                f"{name} is set. That variable belongs to the original MCPD app; "
                "PatrolAssist AI must use its own configuration."
            )
    for name in WATCHED_ENV_VARS:
        marker = find_forbidden_marker(env.get(name))
        if marker:
            raise OriginalMCPDAccessError(
                f"{name} appears to reference the original MCPD environment (matched '{marker}'). Refusing to start."
            )
