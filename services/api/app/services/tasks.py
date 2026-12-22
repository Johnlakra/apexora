"""R31 tasks / reminders. Day boundaries are India time (IST, no DST) because the business runs in India."""
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Lead, Task, User
from app.schemas.tasks import TaskIn, TaskPatch
from app.services.crm import get_lead_scoped

IST = timezone(timedelta(hours=5, minutes=30))
WHEN = ("today", "overdue", "upcoming", "done")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def day_window(at: datetime | None = None) -> tuple[datetime, datetime]:
    """[start, end) of the IST calendar day containing `at`, as aware datetimes."""
    local = (at or utcnow()).astimezone(IST)
    start = local.replace(hour=0, minute=0, second=0, microsecond=0)
    return start, start + timedelta(days=1)


def scoped(scope: str, user_id: int):
    q = select(Task)
    if scope == "own":
        q = q.where(Task.assigned_to == user_id)
    return q


def when_filter(stmt, when: str, at: datetime | None = None):
    """today = not done, due during today (IST) incl. earlier today; overdue = not done, due before now;
    upcoming = not done, due after today; done = completed (newest first); '' = open first, by due date."""
    now = at or utcnow()
    start, end = day_window(now)
    if when == "today":
        return stmt.where(Task.done_at.is_(None), Task.due_at >= start, Task.due_at < end).order_by(Task.due_at)
    if when == "overdue":
        return stmt.where(Task.done_at.is_(None), Task.due_at < now).order_by(Task.due_at)
    if when == "upcoming":
        return stmt.where(Task.done_at.is_(None), Task.due_at >= end).order_by(Task.due_at)
    if when == "done":
        return stmt.where(Task.done_at.is_not(None)).order_by(Task.done_at.desc())
    return stmt.order_by(Task.done_at.is_not(None), Task.due_at)


def task_counts(db: Session, scope: str, user_id: int) -> dict:
    """today/overdue/upcoming as in when_filter, plus `attention` = everything open that is due before the end of
    today (overdue from earlier days + due today), each task counted once."""
    base = scoped(scope, user_id)
    counts = {w: db.scalar(select(func.count()).select_from(when_filter(base, w).order_by(None).subquery()))
              for w in ("today", "overdue", "upcoming")}
    _, end = day_window()
    attention = base.where(Task.done_at.is_(None), Task.due_at < end)
    counts["attention"] = db.scalar(select(func.count()).select_from(attention.subquery()))
    return counts


def task_out(t: Task, assignee: User | None = None) -> dict:
    lead = t.lead
    return {
        "id": t.id, "title": t.title, "notes": t.notes, "due_at": t.due_at, "lead_id": t.lead_id,
        "lead_code": lead.code if lead else None, "customer_name": lead.customer.name if lead else None,
        "assigned_to": t.assigned_to, "assignee": assignee or t.assignee, "done_at": t.done_at,
        "is_done": t.done_at is not None, "is_overdue": t.done_at is None and t.due_at < utcnow(),
        "created_by": t.created_by, "created_at": t.created_at,
    }


def get_task_scoped(db: Session, task_id: int, scope: str, user_id: int) -> Task:
    t = db.scalar(scoped(scope, user_id).where(Task.id == task_id))
    if t is None:
        raise HTTPException(404, "Task not found")
    return t


def _check_assignee(db: Session, user_id: int) -> None:
    u = db.get(User, user_id)
    if u is None or not u.is_active:
        raise HTTPException(422, "User not found or disabled")


def resolve_assignee(db: Session, requested: int | None, *, can_assign: bool, me: int) -> int:
    if requested is None or not can_assign:
        return me
    _check_assignee(db, requested)
    return requested


def create_task(db: Session, body: TaskIn, *, me: int, can_assign: bool, lead_scope: str) -> Task:
    if body.lead_id is not None:
        get_lead_scoped(db, body.lead_id, lead_scope, me)
    t = Task(title=body.title.strip(), notes=body.notes, due_at=body.due_at, lead_id=body.lead_id,
             assigned_to=resolve_assignee(db, body.assigned_to, can_assign=can_assign, me=me), created_by=me)
    db.add(t)
    db.flush()
    return t


def update_task(db: Session, t: Task, body: TaskPatch, *, me: int, can_assign: bool, lead_scope: str) -> None:
    data = body.model_dump(exclude_unset=True)
    if "done" in data:
        done = data.pop("done")
        t.done_at = (t.done_at or utcnow()) if done else None
    if data.get("lead_id") is not None:
        get_lead_scoped(db, data["lead_id"], lead_scope, me)
    if "assigned_to" in data:
        requested = data.pop("assigned_to")
        if requested is not None and can_assign:
            _check_assignee(db, requested)
            t.assigned_to = requested
    for key in ("title", "due_at"):
        if key in data and data[key] is None:
            raise HTTPException(422, f"{key} cannot be empty")
    for k, v in data.items():
        setattr(t, k, v.strip() if k == "title" else v)
    t.updated_by = me
    db.flush()


def sync_lead_follow_up(db: Session, *lead_ids: int | None) -> None:
    """Reminders are the single follow-up mechanism: lead.next_follow_up_at = earliest open task for the lead
    (NULL when none). Call after any task create/update/done/delete, with old and new lead ids."""
    db.flush()
    for lead_id in {i for i in lead_ids if i}:
        lead = db.get(Lead, lead_id)
        if lead is None:
            continue
        lead.next_follow_up_at = db.scalar(select(func.min(Task.due_at)).where(
            Task.lead_id == lead_id, Task.done_at.is_(None)))
    db.flush()
