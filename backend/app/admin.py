"""Owner administration portal (server-rendered, no build step).

Protected by PATROLASSIST_ADMIN_TOKEN. Shows business, coverage, monitoring and
development health, and lets the owner/reviewers approve or reject detected law
changes, register monitored sources, and triage feedback. It never shows officers'
reports — those stay on their phones.
"""
from __future__ import annotations

import html
import os
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Form, HTTPException, Request
from fastapi.responses import HTMLResponse, RedirectResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import monitor
from fastapi.responses import RedirectResponse
from .models import TIERS, AISpend, AIUsage, AuditLog, DetectedChange, DiagnosticIncident, Feedback, Jurisdiction, LegalRecord, MonitorJob, SourceAuthority, User

router = APIRouter()
e = lambda v: html.escape(str(v if v is not None else ""))


def _session(request: Request):
    with request.app.state.session_factory() as s:
        yield s


def _check(request: Request, token: str | None = None) -> str:
    expected = os.environ.get("PATROLASSIST_ADMIN_TOKEN", "")
    got = token or request.cookies.get("pa_admin") or request.query_params.get("token", "")
    if not expected or got != expected:
        raise HTTPException(401, "Admin token required")
    return got


def page(title: str, body: str) -> HTMLResponse:
    nav = " · ".join(f'<a href="/admin{p}">{n}</a>' for p, n in [("", "Dashboard"), ("/review", "Review queue"), ("/sources", "Sources & monitors"), ("/feedback", "Feedback"), ("/audit", "Audit log")])
    return HTMLResponse(f"""<!doctype html><html><head><meta name=viewport content="width=device-width,initial-scale=1"><title>{e(title)}</title>
<style>body{{font-family:-apple-system,Segoe UI,sans-serif;background:#0B1426;color:#F2F5FA;margin:0;padding:16px;max-width:1100px}}a{{color:#3D8BFD}}
table{{border-collapse:collapse;width:100%;margin:8px 0}}td,th{{border-bottom:1px solid #24344F;padding:6px;text-align:left;vertical-align:top;font-size:14px}}
.card{{background:#152238;border:1px solid #24344F;border-radius:12px;padding:12px;margin:10px 0}}.grid{{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px}}
.n{{font-size:26px;font-weight:700}}.m{{color:#9AA8BF;font-size:13px}}input,select,textarea{{background:#0B1426;color:#F2F5FA;border:1px solid #24344F;border-radius:8px;padding:6px}}
button{{background:#3D8BFD;color:#fff;border:0;border-radius:8px;padding:6px 12px}}pre{{white-space:pre-wrap;font-size:12px;max-height:240px;overflow:auto;background:#0B1426;padding:8px}}
.bad{{color:#F5B942}}</style></head><body><h2>PatrolAssist AI · Owner portal</h2><p>{nav}</p><h3>{e(title)}</h3>{body}</body></html>""")


@router.get("/admin/login", response_class=HTMLResponse)
def login_form():
    return page("Sign in", '<form method=post action="/admin/login"><input name=token type=password placeholder="Admin token"> <button>Sign in</button></form>')


@router.post("/admin/login")
def login(request: Request, token: str = Form(...)):
    _check(request, token)
    r = RedirectResponse("/admin", status_code=303)
    r.set_cookie("pa_admin", token, httponly=True, samesite="strict", secure=request.url.scheme == "https")
    return r


@router.get("/admin", response_class=HTMLResponse)
def dashboard(request: Request, s: Session = Depends(_session)):
    _check(request)
    users = s.scalar(select(func.count(User.id))) or 0
    by_tier = dict(s.execute(select(User.tier, func.count(User.id)).group_by(User.tier)).all())
    ai_today = s.scalar(select(func.coalesce(func.sum(AIUsage.count), 0)).where(AIUsage.day == date.today())) or 0
    pending = s.scalar(select(func.count(DetectedChange.id)).where(DetectedChange.status == "pending")) or 0
    records = s.scalar(select(func.count(LegalRecord.id))) or 0
    fresh = monitor.freshness(s)
    failing = [f for f in fresh if f["state"] in ("failing", "overdue")]
    fb = s.scalar(select(func.count(Feedback.id)).where(Feedback.status == "new")) or 0
    covered = s.scalar(select(func.count(Jurisdiction.code)).where(Jurisdiction.coverage_status != "not_yet_integrated")) or 0
    from . import ai as _ai
    spend_rows = s.scalars(select(AISpend).where(AISpend.day >= date.today() - timedelta(days=29)).order_by(AISpend.day.desc())).all()
    spend_today = sum(_ai.estimate_usd(r.input_tokens, r.output_tokens) for r in spend_rows if r.day == date.today())
    spend_30 = sum(_ai.estimate_usd(r.input_tokens, r.output_tokens) for r in spend_rows)
    tiles = [("Users", users), ("AI spend today (est.)", f"${spend_today:.2f} of ${_ai.daily_budget_usd():.2f}"), ("AI spend, 30 days (est.)", f"${spend_30:.2f}"), ("Paid", sum(v for k, v in by_tier.items() if k != "free")), ("AI requests today", ai_today), ("Pending law changes", pending),
             ("Legal records", records), ("Jurisdictions with content", f"{covered}/58"), ("Monitors", len(fresh)), ("Failing / overdue", len(failing)), ("New feedback", fb)]
    body = '<div class=grid>' + "".join(f'<div class=card><div class=n>{e(v)}</div><div class=m>{e(k)}</div></div>' for k, v in tiles) + "</div>"
    body += "<div class=card><b>Subscribers by tier</b><table>" + "".join(f"<tr><td>{e(t)}</td><td>{by_tier.get(t, 0)}</td><td class=m>{lim} AI requests/day</td></tr>" for t, lim in TIERS.items()) + "</table><p class=m>Revenue comes from App Store / Google Play reports; connect RevenueCat to show it here.</p></div>"
    pin, pout = _ai.price_per_million()
    body += ("<div class=card><b>AI spending by day</b> <span class=m>Estimated from token counts at "
             f"${pin:g} / ${pout:g} per 1M input/output tokens. Daily cutoff ${_ai.daily_budget_usd():g}: AI pauses for the rest of the day when reached. "
             "Change PATROLASSIST_AI_DAILY_BUDGET_USD, PATROLASSIST_AI_PRICE_IN_PER_M and PATROLASSIST_AI_PRICE_OUT_PER_M on the server; no app release needed.</span><table>"
             "<tr><th>Day</th><th>Model</th><th>Requests</th><th>Input tokens</th><th>Output tokens</th><th>Est. $</th></tr>" + "".join(
                 f"<tr><td>{r.day}</td><td>{e(r.model)}</td><td>{r.requests}</td><td>{r.input_tokens:,}</td><td>{r.output_tokens:,}</td><td>${_ai.estimate_usd(r.input_tokens, r.output_tokens):.2f}</td></tr>" for r in spend_rows) + "</table></div>")
    if failing:
        body += "<div class=card><b class=bad>Monitors needing attention</b><table>" + "".join(f"<tr><td>{e(f['jurisdiction'])}</td><td>{e(f['url'])}</td><td>{e(f['state'])}</td><td class=m>{e(f['last_error'])[:200]}</td></tr>" for f in failing) + "</table></div>"
    rows = s.scalars(select(Jurisdiction).order_by(Jurisdiction.code)).all()
    body += "<div class=card><b>Coverage</b><table><tr><th>Jurisdiction</th><th>Status</th><th>Records</th><th>Last sync</th></tr>" + "".join(
        f"<tr><td>{e(j.name)}</td><td>{e(j.coverage_status)}</td><td>{s.scalar(select(func.count(LegalRecord.id)).where(LegalRecord.jurisdiction_code == j.code))}</td><td class=m>{e(j.last_successful_sync or '—')}</td></tr>" for j in rows) + "</table></div>"
    return page("Dashboard", body)


@router.get("/admin/review", response_class=HTMLResponse)
def review_queue(request: Request, s: Session = Depends(_session)):
    _check(request)
    items = s.scalars(select(DetectedChange).where(DetectedChange.status == "pending").order_by(DetectedChange.detected_at)).all()
    if not items:
        return page("Review queue", "<p>No pending changes.</p>")
    by_job: dict[int, int] = {}
    for c in items:
        by_job[c.job_id] = by_job.get(c.job_id, 0) + 1
    body = "<div class=card><b>Bulk actions</b><p class=m>For a first import of official text you have spot-checked. Interpretive content is never bulk-published.</p>" + "".join(
        f"""<form method=post action="/admin/review/bulk/{jid}" style="margin:6px 0">Monitor #{jid} ({e((s.get(MonitorJob, jid).title_hint if s.get(MonitorJob, jid) else ''))}): {n} pending
<input name=reviewer placeholder="Your name" required> <button>Verify & publish all {n}</button></form>""" for jid, n in by_job.items()) + "</div>"
    items = items[:50]
    for c in items:
        body += f"""<div class=card><b>{e(c.jurisdiction_code)} · {e(c.citation)}</b> — {e(c.title)} <span class=m>({e(c.change_kind)}, risk {e(c.risk)}, detected {e(c.detected_at)})</span>
<p class=m>Source: <a href="{e(c.source_url)}">{e(c.source_url)}</a></p><div class=grid><div><b>Previous</b><pre>{e(c.previous_text) or '(new)'}</pre></div><div><b>New official text</b><pre>{e(c.official_text)}</pre></div></div>
<form method=post action="/admin/review/{c.id}"><input name=effective_date placeholder="Effective date YYYY-MM-DD" value="{e(c.effective_date or '')}">
<select name=legal_status>{''.join(f'<option {"selected" if st == c.legal_status else ""}>{st}</option>' for st in ["in_effect", "future_effective", "repealed", "superseded", "suspended", "enjoined"])}</select>
<input name=reviewer placeholder="Your name" required> <input name=note placeholder="Note"> <button name=action value=publish>Verify & publish</button> <button name=action value=reject style="background:#C2410C">Reject</button></form></div>"""
    return page(f"Review queue ({len(items)})", body)


@router.post("/admin/review/{change_id}")
def review_action(change_id: int, request: Request, action: str = Form(...), reviewer: str = Form(...), note: str = Form(""),
                  effective_date: str = Form(""), legal_status: str = Form("in_effect"), s: Session = Depends(_session)):
    _check(request)
    ch = s.get(DetectedChange, change_id)
    if not ch:
        raise HTTPException(404)
    if action == "publish":
        ch.effective_date = date.fromisoformat(effective_date) if effective_date else None
        ch.legal_status = legal_status
        monitor.publish(s, ch, reviewer=f"reviewer:{reviewer}", note=note)
    else:
        monitor.reject(s, ch, reviewer=f"reviewer:{reviewer}", note=note)
    s.commit()
    return RedirectResponse("/admin/review", status_code=303)


@router.post("/admin/review/bulk/{job_id}")
def review_bulk(job_id: int, request: Request, reviewer: str = Form(...), s: Session = Depends(_session)):
    _check(request)
    pending = s.scalars(select(DetectedChange).where(DetectedChange.job_id == job_id, DetectedChange.status == "pending")).all()
    for ch in pending:
        monitor.publish(s, ch, reviewer=f"reviewer:{reviewer} (bulk)")
    s.add(AuditLog(actor=f"reviewer:{reviewer}", action="monitor.bulk_published", subject=f"job {job_id}", detail={"count": len(pending)}))
    s.commit()
    return RedirectResponse("/admin/review", status_code=303)


@router.get("/admin/sources", response_class=HTMLResponse)
def sources(request: Request, s: Session = Depends(_session)):
    _check(request)
    srcs = s.scalars(select(SourceAuthority).order_by(SourceAuthority.jurisdiction_code, SourceAuthority.id)).all()
    jobs = monitor.freshness(s)
    body = "<div class=card><b>Registered sources</b><table><tr><th>ID</th><th>Name</th><th>Jurisdiction</th><th>Status</th><th></th></tr>" + "".join(
        f"""<tr><td>{e(x.id)}</td><td><a href="{e(x.url)}">{e(x.name)}</a></td><td>{e(x.jurisdiction_code)}</td><td>{e(x.status)}</td>
<td><form method=post action="/admin/sources/{e(x.id)}/status"><select name=status>{''.join(f'<option {"selected" if st == x.status else ""}>{st}</option>' for st in ["candidate", "verified", "disabled"])}</select><button>Set</button></form></td></tr>""" for x in srcs) + "</table><p class=m>Only sources marked <b>verified</b> (official, terms checked) auto-publish official text. Candidates go to the review queue.</p></div>"
    body += """<div class=card><b>Register a source</b><form method=post action="/admin/sources"><input name=id placeholder="id (e.g. ga-ocga-16)" required> <input name=name placeholder="Name" required>
<input name=url placeholder="Official URL" required size=40> <input name=jurisdiction placeholder="US-GA" required> <button>Add</button></form></div>"""
    body += "<div class=card><b>Monitors</b><table><tr><th>#</th><th>Jurisdiction</th><th>URL</th><th>State</th><th>Last success</th></tr>" + "".join(
        f"<tr><td>{j['job_id']}</td><td>{e(j['jurisdiction'])}</td><td>{e(j['url'])}</td><td class={'bad' if j['state'] != 'current' else ''}>{e(j['state'])}</td><td class=m>{e(j['last_success'] or '—')}</td></tr>" for j in jobs) + "</table></div>"
    body += """<div class=card><b>Add monitor</b><form method=post action="/admin/monitors"><input name=source_id placeholder="source id" required> <input name=jurisdiction placeholder="US-FED" required>
<input name=url placeholder="URL of the official publication" required size=40> <select name=adapter><option>plain_text</option><option>uslm_xml</option></select>
<input name=citation_hint placeholder="Citation (plain_text)"> <input name=title_hint placeholder="Title"> <input name=interval_minutes value=1440 size=6>
<select name=category><option>Legal update</option><option>Court decision</option><option>Forms</option><option>Certification</option><option>Training</option><option>Standards</option></select> <button>Add</button></form></div>"""
    return page("Sources & monitors", body)


@router.post("/admin/sources")
def add_source(request: Request, id: str = Form(...), name: str = Form(...), url: str = Form(...), jurisdiction: str = Form(...), s: Session = Depends(_session)):
    _check(request)
    if not s.get(Jurisdiction, jurisdiction):
        raise HTTPException(400, "Unknown jurisdiction")
    s.add(SourceAuthority(id=id, name=name, url=url, jurisdiction_code=jurisdiction, source_type="official_publication", access_methods=["website"], status="candidate", reliability_tier=1, notes="Added in owner portal"))
    j = s.get(Jurisdiction, jurisdiction)
    if j.coverage_status == "not_yet_integrated":
        j.coverage_status = "source_configured"
    s.commit()
    return RedirectResponse("/admin/sources", status_code=303)


@router.post("/admin/sources/{sid}/status")
def set_source_status(sid: str, request: Request, status: str = Form(...), s: Session = Depends(_session)):
    _check(request)
    src = s.get(SourceAuthority, sid)
    if not src or status not in ("candidate", "verified", "disabled"):
        raise HTTPException(400)
    src.status = status
    s.add(AuditLog(actor="owner", action="source.status", subject=sid, detail={"status": status}))
    s.commit()
    return RedirectResponse("/admin/sources", status_code=303)


@router.post("/admin/monitors")
def add_monitor(request: Request, source_id: str = Form(...), jurisdiction: str = Form(...), url: str = Form(...), adapter: str = Form("plain_text"),
                citation_hint: str = Form(""), title_hint: str = Form(""), interval_minutes: int = Form(1440), category: str = Form("Legal update"), s: Session = Depends(_session)):
    _check(request)
    if not s.get(SourceAuthority, source_id):
        raise HTTPException(400, "Register the source first")
    s.add(MonitorJob(source_id=source_id, jurisdiction_code=jurisdiction, url=url, adapter=adapter, citation_hint=citation_hint, title_hint=title_hint,
                     interval_minutes=max(60, interval_minutes), category=category, next_run=datetime.now(timezone.utc)))
    s.commit()
    return RedirectResponse("/admin/sources", status_code=303)


@router.get("/admin/feedback", response_class=HTMLResponse)
def feedback(request: Request, s: Session = Depends(_session)):
    _check(request)
    rows = s.scalars(select(Feedback).order_by(Feedback.created_at.desc()).limit(200)).all()
    counts = dict(s.execute(select(Feedback.category, func.count(Feedback.id)).group_by(Feedback.category)).all())
    body = "<div class=card><b>By category</b> " + " · ".join(f"{e(k)}: {v}" for k, v in sorted(counts.items(), key=lambda x: -x[1])) + "</div>"
    body += "<table><tr><th>When</th><th>Category</th><th>Message</th><th>Status</th></tr>" + "".join(
        f"<tr><td class=m>{e(f.created_at)}</td><td>{e(f.category)}</td><td>{e(f.message)}</td><td><form method=post action='/admin/feedback/{f.id}'><select name=status>{''.join(f'<option {"selected" if st == f.status else ""}>{st}</option>' for st in ['new', 'planned', 'done', 'wontfix'])}</select><button>Set</button></form></td></tr>" for f in rows) + "</table>"
    return page("Feedback", body)


@router.post("/admin/feedback/{fid}")
def set_feedback(fid: int, request: Request, status: str = Form(...), s: Session = Depends(_session)):
    _check(request)
    f = s.get(Feedback, fid)
    if f:
        f.status = status
        s.commit()
    return RedirectResponse("/admin/feedback", status_code=303)


@router.get("/admin/audit", response_class=HTMLResponse)
def audit(request: Request, s: Session = Depends(_session)):
    _check(request)
    rows = s.scalars(select(AuditLog).order_by(AuditLog.id.desc()).limit(300)).all()
    return page("Audit log", "<table><tr><th>When</th><th>Actor</th><th>Action</th><th>Subject</th><th>Detail</th></tr>" + "".join(
        f"<tr><td class=m>{e(a.at)}</td><td>{e(a.actor)}</td><td>{e(a.action)}</td><td>{e(a.subject)}</td><td class=m>{e(a.detail)}</td></tr>" for a in rows) + "</table>")


@router.get("/admin/incidents", response_class=HTMLResponse)
def incidents(request: Request, s: Session = Depends(_session)):
    _check(request)
    rows = s.scalars(select(DiagnosticIncident).order_by(DiagnosticIncident.last_seen_at.desc(), DiagnosticIncident.id.desc()).limit(200)).all()
    body = "<table><tr><th>ID</th><th>Subsystem</th><th>Code</th><th>Action</th><th>Status</th><th>Count</th><th>Last Seen</th><th>Update</th></tr>"
    for r in rows:
        opts = "".join(
            f"<option value='{st}'{' selected' if r.status == st else ''}>{st}</option>"
            for st in ("detected", "contained", "reproducing", "corrected", "verified", "resolved")
        )
        form = (
            f"<form method='post' action='/admin/incidents/{r.id}' style='display:flex;gap:4px'>"
            f"<select name='status'>{opts}</select>"
            f"<input name='recovery_action' value='{e(r.recovery_action or '')}' placeholder='recovery action'/>"
            f"<button type='submit'>Save</button></form>"
        )
        body += (
            f"<tr><td class=m>{r.id}</td><td>{e(r.subsystem)}</td><td class=m>{e(r.code)}</td>"
            f"<td>{e(r.action)}</td><td>{e(r.status)}</td><td>{r.occurrences}</td>"
            f"<td class=m>{e(r.last_seen_at)}</td><td>{form}</td></tr>"
        )
    body += "</table>"
    return page("Diagnostic Incidents", body)


@router.post("/admin/incidents/{iid}")
async def update_incident(iid: int, request: Request, s: Session = Depends(_session)):
    _check(request)
    row = s.get(DiagnosticIncident, iid)
    if not row:
        return RedirectResponse("/admin/incidents", status_code=303)
    form = await request.form()
    status = str(form.get("status") or "").strip().lower()
    if status in ("detected", "contained", "reproducing", "corrected", "verified", "resolved"):
        row.status = status
    action = form.get("recovery_action")
    if action is not None:
        row.recovery_action = str(action)[:120]
    s.commit()
    return RedirectResponse("/admin/incidents", status_code=303)
