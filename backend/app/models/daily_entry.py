from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, Date, DateTime, Integer, Numeric
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, SyncMixin

if TYPE_CHECKING:
    from app.models.opportunity import Opportunity


class DailyEntry(SyncMixin, Base):
    """One row per day. Weight may be empty until the user weighs in."""

    __tablename__ = "daily_entry"
    __table_args__ = (
        CheckConstraint("pomodoros >= 0", name="ck_daily_entry_pomodoros"),
        CheckConstraint("weight_kg IS NULL OR weight_kg > 0", name="ck_daily_entry_weight"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    entry_date: Mapped[date] = mapped_column(Date, unique=True)
    pomodoros: Mapped[int] = mapped_column(Integer, default=0)
    weight_kg: Mapped[Decimal | None] = mapped_column(Numeric(5, 2), nullable=True)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    opportunities: Mapped[list[Opportunity]] = relationship(
        back_populates="entry", order_by="Opportunity.id", cascade="all, delete-orphan"
    )
