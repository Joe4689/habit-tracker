from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import delete, select
from sqlalchemy.orm import Session, selectinload

from app.models import DailyEntry


class EntryRepository:
    def __init__(self, session: Session) -> None:
        self.s = session

    def by_date(self, day: date, *, include_deleted: bool = False) -> DailyEntry | None:
        stmt = (
            select(DailyEntry)
            .where(DailyEntry.entry_date == day)
            .options(selectinload(DailyEntry.opportunities))
        )
        if not include_deleted:
            stmt = stmt.where(DailyEntry.deleted_at.is_(None))
        return self.s.scalars(stmt).first()

    def in_range(self, start: date, end: date) -> list[DailyEntry]:
        stmt = (
            select(DailyEntry)
            .where(
                DailyEntry.entry_date >= start,
                DailyEntry.entry_date <= end,
                DailyEntry.deleted_at.is_(None),
            )
            .options(selectinload(DailyEntry.opportunities))
            .order_by(DailyEntry.entry_date)
        )
        return list(self.s.scalars(stmt))

    def last_weight_before(self, day: date) -> Decimal | None:
        stmt = (
            select(DailyEntry.weight_kg)
            .where(
                DailyEntry.entry_date < day,
                DailyEntry.weight_kg.is_not(None),
                DailyEntry.deleted_at.is_(None),
            )
            .order_by(DailyEntry.entry_date.desc())
            .limit(1)
        )
        return self.s.scalars(stmt).first()

    def create(self, day: date, pomodoros: int = 0, weight_kg: Decimal | None = None) -> DailyEntry:
        entry = DailyEntry(entry_date=day, pomodoros=pomodoros, weight_kg=weight_kg)
        self.s.add(entry)
        self.s.flush()
        return entry

    def deleted_since(self, since: datetime) -> list[DailyEntry]:
        stmt = (
            select(DailyEntry)
            .where(DailyEntry.deleted_at.is_not(None), DailyEntry.deleted_at >= since)
            .order_by(DailyEntry.deleted_at.desc())
        )
        return list(self.s.scalars(stmt))

    def purge_deleted_before(self, cutoff: datetime) -> int:
        result = self.s.execute(
            delete(DailyEntry).where(
                DailyEntry.deleted_at.is_not(None), DailyEntry.deleted_at < cutoff
            )
        )
        return int(getattr(result, "rowcount", 0) or 0)
