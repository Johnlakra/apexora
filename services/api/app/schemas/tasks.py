from datetime import datetime

from pydantic import BaseModel, Field

from app.schemas.common import ORM
from app.schemas.crm import UserBrief


class TaskIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    notes: str | None = Field(default=None, max_length=5000)
    due_at: datetime
    lead_id: int | None = None
    assigned_to: int | None = None  # ignored without tasks:assign (always yourself)


class TaskPatch(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    notes: str | None = Field(default=None, max_length=5000)
    due_at: datetime | None = None
    lead_id: int | None = None
    assigned_to: int | None = None
    done: bool | None = None


class TaskOut(ORM):
    id: int
    title: str
    notes: str | None
    due_at: datetime
    lead_id: int | None
    lead_code: str | None = None
    customer_name: str | None = None
    assigned_to: int
    assignee: UserBrief | None = None
    done_at: datetime | None
    is_done: bool
    is_overdue: bool
    created_by: int | None
    created_at: datetime


class TaskCounts(BaseModel):
    today: int
    overdue: int
    upcoming: int
    attention: int  # overdue + due later today, no double counting (header badge)
