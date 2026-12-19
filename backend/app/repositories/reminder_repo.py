from __future__ import annotations

from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Reminder


class ReminderRepository:
    def __init__(self, session: Session) -> None:
        self.s = session

    def get(self, reminder_id: int) -> Reminder | None:
        return self.s.get(Reminder, reminder_id)

    def exists(self, dedupe_key: str) -> bool:
        stmt = select(Reminder.id).where(Reminder.dedupe_key == dedupe_key)
        return self.s.scalars(stmt).first() is not None

    def add(self, reminder: Reminder) -> None:
        self.s.add(reminder)
        self.s.flush()

    def pending(self, start: datetime, now: datetime) -> list[Reminder]:
        """Not yet shown and due between start (inclusive) and now."""
        stmt = (
            select(Reminder)
            .where(Reminder.fired_at.is_(None), Reminder.due_at >= start, Reminder.due_at <= now)
            .order_by(Reminder.due_at, Reminder.id)
        )
        return list(self.s.scalars(stmt))
