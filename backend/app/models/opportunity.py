from __future__ import annotations

import enum
from datetime import date, datetime
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, Date, DateTime, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, SyncMixin

if TYPE_CHECKING:
    from app.models.daily_entry import DailyEntry


class OpportunityStatus(enum.StrEnum):
    OPEN = "Open"
    APPLIED = "Applied"
    DONE = "Done"
    DROPPED = "Dropped"


# Open and Applied opportunities still get deadline reminders.
ACTIVE_STATUSES = (OpportunityStatus.OPEN, OpportunityStatus.APPLIED)


class Opportunity(SyncMixin, Base):
    __tablename__ = "opportunity"
    __table_args__ = (
        CheckConstraint(
            "status IN ('Open', 'Applied', 'Done', 'Dropped')", name="ck_opportunity_status"
        ),
        CheckConstraint("length(title) BETWEEN 3 AND 120", name="ck_opportunity_title"),
        Index("ix_opportunity_status_deadline", "status", "deadline"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    daily_entry_id: Mapped[int] = mapped_column(
        ForeignKey("daily_entry.id", ondelete="CASCADE"), index=True
    )
    title: Mapped[str] = mapped_column(String(120))
    note: Mapped[str] = mapped_column(Text)
    conditions: Mapped[str] = mapped_column(Text)
    link: Mapped[str] = mapped_column(String(2048))
    deadline: Mapped[date] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(16), default=OpportunityStatus.OPEN.value)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    entry: Mapped[DailyEntry] = relationship(back_populates="opportunities")
