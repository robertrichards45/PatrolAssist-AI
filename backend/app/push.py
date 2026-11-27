"""Push notifications through the Expo push service. Queued in PushOutbox and sent in
batches by the worker: each device gets at most one summary per run."""
from __future__ import annotations

from typing import Callable

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Membership, PushOutbox, PushToken

Sender = Callable[[list[dict]], None]
EXPO_URL = "https://exp.host/--/api/v2/push/send"


def expo_sender(messages: list[dict]) -> None:  # pragma: no cover - network
    import httpx
    for i in range(0, len(messages), 100):
        httpx.post(EXPO_URL, json=messages[i:i + 100], timeout=30).raise_for_status()


def flush(s: Session, send: Sender = expo_sender) -> int:
    items = s.scalars(select(PushOutbox).where(PushOutbox.sent.is_(False))).all()
    if not items:
        return 0
    tokens = s.scalars(select(PushToken)).all()
    org_members: dict[int, set[int]] = {}
    for it in items:
        if it.org_id is not None and it.org_id not in org_members:
            org_members[it.org_id] = set(s.scalars(select(Membership.user_id).where(Membership.org_id == it.org_id)))
    messages = []
    for t in tokens:
        mine = [it for it in items if (it.jurisdiction_code and it.jurisdiction_code in (t.jurisdictions or [])) or (it.org_id is not None and t.user_id in org_members[it.org_id])]
        if not mine:
            continue
        laws = [it for it in mine if it.kind == "law"]
        pols = [it for it in mine if it.kind == "policy"]
        parts = []
        if laws:
            parts.append(f"{len(laws)} law change{'s' if len(laws) > 1 else ''}")
        if pols:
            parts.append(f"{len(pols)} policy update{'s' if len(pols) > 1 else ''}")
        body = "; ".join(it.text for it in mine[:3]) + (" …" if len(mine) > 3 else "")
        messages.append({"to": t.token, "title": " and ".join(parts) + " for you", "body": body, "sound": "default", "data": {"screen": "/updates"}})
    if messages:
        send(messages)
    for it in items:
        it.sent = True
    return len(messages)
