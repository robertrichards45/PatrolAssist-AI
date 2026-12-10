"""Opt-in authenticated organization leave policy configuration API.

Not employee leave processing. The application factory defaults to disabled.
No payroll, real personnel records or externally sourced entitlements.
"""
from datetime import date, datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Response
from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictInt, StrictStr
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .leave_catalog import (CatalogAccessDenied, CatalogVersionConflict, category_catalog,
                            category_history, publish_category)
from .leave_domain import Category, LeaveError, Unit
from .models import AuditLog, User


class CategoryPublication(BaseModel):
    model_config = ConfigDict(extra="forbid")
    expected_version: Annotated[StrictInt, Field(ge=0, le=2147483646)]
    label: Annotated[StrictStr, Field(min_length=1, max_length=160)]
    unit: Unit
    increment: Annotated[StrictStr, Field(min_length=1, max_length=15)]
    bucket: Annotated[StrictStr, Field(min_length=1, max_length=60)]
    effective: date
    policy_reference: Annotated[StrictStr, Field(min_length=1, max_length=300)]
    enabled: StrictBool = False


class CategoryView(BaseModel):
    code: str
    version: int
    label: str
    unit: Unit
    increment: str
    bucket: str
    effective: date
    policy_reference: str
    enabled: bool


class CatalogView(BaseModel):
    org_id: int
    as_of: date
    categories: list[CategoryView]


class HistoryView(BaseModel):
    org_id: int
    code: str
    versions: list[CategoryView]
    next_after_version: int | None


def _view(c: Category) -> CategoryView:
    return CategoryView(code=c.code, version=c.version, label=c.label, unit=c.unit,
                        increment=format(c.increment, "f"), bucket=c.balance_bucket or c.code,
                        effective=c.effective, policy_reference=c.source, enabled=c.enabled)


def _error(e: LeaveError) -> HTTPException:
    if isinstance(e, CatalogAccessDenied):
        return HTTPException(404, "Department resource not found")
    if isinstance(e, CatalogVersionConflict):
        return HTTPException(409, "Category changed; refresh before retrying")
    return HTTPException(422, str(e))


def build_leave_router(get_session, current_user):
    r = APIRouter(prefix="/v1/orgs/{org_id}/leave-categories")

    @r.get("", response_model=CatalogView)
    def catalog(org_id: int, response: Response, as_of: date = Query(...),
                user: User = Depends(current_user), s: Session = Depends(get_session)):
        try:
            categories = category_catalog(s, org_id, user.id, as_of)
        except LeaveError as exc:
            raise _error(exc) from exc
        response.headers["Cache-Control"] = "private, no-store"
        return CatalogView(org_id=org_id, as_of=as_of, categories=[_view(c) for c in categories])

    @r.get("/{code}/history", response_model=HistoryView)
    def history(org_id: int, response: Response, code: str = Path(min_length=1, max_length=60),
                after_version: int = Query(0, ge=0, le=2147483647), limit: int = Query(50, ge=1, le=100),
                user: User = Depends(current_user), s: Session = Depends(get_session)):
        try:
            versions, cursor = category_history(s, org_id, user.id, code, after_version, limit)
        except LeaveError as exc:
            raise _error(exc) from exc
        response.headers["Cache-Control"] = "private, no-store"
        return HistoryView(org_id=org_id, code=code, versions=[_view(c) for c in versions],
                           next_after_version=cursor)

    @r.post("/{code}", response_model=CategoryView, status_code=201)
    def publish(org_id: int, req: CategoryPublication, response: Response,
                code: str = Path(min_length=1, max_length=60),
                user: User = Depends(current_user), s: Session = Depends(get_session)):
        try:
            # Pilot uses UTC effective date; agency timezone configuration is still required.
            today = datetime.now(timezone.utc).date()
            result = publish_category(s, org_id, user.id, code=code, today=today, **req.model_dump())
            s.add(AuditLog(actor=f"user:{user.id}", action="leave.category_published",
                           subject=f"org:{org_id}:{code}", detail={
                               "version": result.version, "effective": result.effective.isoformat(),
                               "enabled": result.enabled, "unit": result.unit.value,
                           }))
            s.commit()
        except LeaveError as exc:
            s.rollback()
            raise _error(exc) from exc
        except IntegrityError as exc:
            s.rollback()
            raise HTTPException(409, "Configuration conflict; refresh before retrying") from exc
        response.headers["Cache-Control"] = "private, no-store"
        return _view(result)

    return r
