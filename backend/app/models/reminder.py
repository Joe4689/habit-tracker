from __future__ import annotations

import enum
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, SyncMixin


class ReminderKind(enum.StrEnum):
    DEADLINE_3D = "deadline_3d"
    DEADLINE_1D = "deadline_1d"
    DEADLINE_DAY = "deadline_day"
    DAILY = "daily"
    ALARM = "alarm"


class Reminder(SyncMixin, Base):
    """A notification that became due. fired_at makes it idempotent across restarts."""

    __tablename__ = "reminder"
    __table_args__ = (
        CheckConstraint(
            "kind IN ('deadline_3d', 'deadline_1d', 'deadline_day', 'daily', 'alarm')",
            name="ck_reminder_kind",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    opportunity_id: Mapped[int | None] = mapped_column(
        ForeignKey("opportunity.id", ondelete="CASCADE"), nullable=True
    )
    kind: Mapped[str] = mapped_column(String(16))
    # e.g. "alarm:2026-12-18" or "deadline_1d:42:2026-12-18"; one reminder per key, ever.
    dedupe_key: Mapped[str] = mapped_column(String(80), unique=True)
    due_at: Mapped[datetime] = mapped_column(DateTime, index=True)
    fired_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    snoozed_count: Mapped[int] = mapped_column(Integer, default=0)
