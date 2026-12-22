"""R31 reminders: quick-add from anywhere in the ERP, Today list, overdue badge."""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.audit import audit, snapshot
from app.core.idempotency import Idempotency, idempotency_header
from app.core.permissions import Principal, require
from app.db.session import get_db
from app.models import Task
from app.schemas.common import Page
from app.schemas.tasks import TaskCounts, TaskIn, TaskOut, TaskPatch
from app.services.tasks import (
    create_task, get_task_scoped, scoped, sync_lead_follow_up, task_counts, task_out, update_task, when_filter,
)

router = APIRouter(prefix="/tasks", tags=["Tasks"])


@router.get("", response_model=Page[TaskOut])
def list_tasks(db: Session = Depends(get_db), p: Principal = Depends(require("tasks", "list")),
               when: str | None = Query(None, pattern="^(today|overdue|upcoming|done)$"),
               lead_id: int | None = None, assigned_to: int | None = None,
               page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=200)):
    stmt = scoped(p.scope, p.id)
    if lead_id:
        stmt = stmt.where(Task.lead_id == lead_id)
    if assigned_to:
        stmt = stmt.where(Task.assigned_to == assigned_to)
    stmt = when_filter(stmt, when or "")
    total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery()))
    rows = db.scalars(stmt.offset((page - 1) * page_size).limit(page_size)).unique().all()
    return {"items": [task_out(t) for t in rows], "total": total, "page": page, "page_size": page_size}


@router.get("/summary", response_model=TaskCounts)
def summary(db: Session = Depends(get_db), p: Principal = Depends(require("tasks", "list"))):
    """Counts for the header badge (overdue) and the dashboard Today card."""
    return task_counts(db, p.scope, p.id)


@router.post("", response_model=TaskOut, status_code=201)
def add_task(body: TaskIn, db: Session = Depends(get_db), p: Principal = Depends(require("tasks", "create")),
             idempotency_key: str | None = Depends(idempotency_header)):
    idem = Idempotency(db, scope="tasks", key=idempotency_key, user_id=p.id)
    if (prior := idem.begin()) is not None:
        existing = db.get(Task, prior.entity_id) if prior.entity_id else None
        if existing is None:
            raise HTTPException(409, "This reminder was already created and has since been deleted")
        return task_out(existing)
    t = create_task(db, body, me=p.id, can_assign=p.perms.can("tasks", "assign"), lead_scope=p.perms.scope("leads"))
    sync_lead_follow_up(db, t.lead_id)
    audit(db, actor_id=p.id, module="tasks", entity="task", entity_id=t.id, action="create", after=snapshot(t), ip=p.ip)
    idem.finish(entity_id=t.id)
    db.commit()
    db.refresh(t)
    return task_out(t)


@router.patch("/{task_id}", response_model=TaskOut)
def edit_task(task_id: int, body: TaskPatch, db: Session = Depends(get_db), p: Principal = Depends(require("tasks", "update"))):
    t = get_task_scoped(db, task_id, p.scope, p.id)
    before = snapshot(t)
    update_task(db, t, body, me=p.id, can_assign=p.perms.can("tasks", "assign"), lead_scope=p.perms.scope("leads"))
    sync_lead_follow_up(db, before.get("lead_id"), t.lead_id)
    audit(db, actor_id=p.id, module="tasks", entity="task", entity_id=t.id, action="update", before=before, after=snapshot(t), ip=p.ip)
    db.commit()
    db.refresh(t)
    return task_out(t)


@router.delete("/{task_id}", status_code=204)
def delete_task(task_id: int, db: Session = Depends(get_db), p: Principal = Depends(require("tasks", "delete"))):
    t = get_task_scoped(db, task_id, p.scope, p.id)
    audit(db, actor_id=p.id, module="tasks", entity="task", entity_id=t.id, action="delete", before=snapshot(t), ip=p.ip)
    lead_id = t.lead_id
    db.delete(t)
    sync_lead_follow_up(db, lead_id)
    db.commit()
