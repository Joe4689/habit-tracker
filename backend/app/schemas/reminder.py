from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel

from app.models.reminder import ReminderKind


class ReminderOut(BaseModel):
    id: int
    kind: ReminderKind
    title: str
    body: str
    due_at: datetime
    urgent: bool
    opportunity_id: int | None
    missing: list[str]
    snoozed_count: int
    can_snooze: bool


class BackupOut(BaseModel):
    name: str
    created_at: datetime
    size_bytes: int


class HealthOut(BaseModel):
    status: str
    db_revision: str | None
    integrity_ok: bool
    version: str
