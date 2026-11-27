"""Background worker for the Continuous Intelligence Engine.

Run as a separate process (its own Railway service):  python -m app.worker
It checks every minute for monitors that are due, runs them with backoff on
failure, and publishes official text from verified sources. Interpretive content
always waits for a human reviewer in the owner portal.
"""
from __future__ import annotations

import logging
import time

from . import guard
from .db import Base, make_engine, make_session_factory
from .monitor import run_due_jobs
from .push import flush as flush_push
from .registry import seed_registries

log = logging.getLogger("patrolassist.worker")


def main(poll_seconds: int = 60) -> None:  # pragma: no cover - long-running loop
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    guard.assert_not_original_mcpd()
    engine = make_engine()
    Base.metadata.create_all(engine)
    Session = make_session_factory(engine)
    with Session.begin() as s:
        seed_registries(s)
    log.info("Continuous Intelligence Engine started")
    while True:
        try:
            with Session.begin() as s:
                stats = run_due_jobs(s)
                stats["pushed"] = flush_push(s)
            if stats["jobs"] or stats["pushed"]:
                log.info("monitor run: %s", stats)
        except Exception:  # noqa: BLE001 - keep the loop alive; failures are logged and audited per job
            log.exception("monitor run failed")
        time.sleep(poll_seconds)


if __name__ == "__main__":
    main()
