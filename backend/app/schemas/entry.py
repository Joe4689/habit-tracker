from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, field_serializer

from app.schemas.common import Pomodoros, WeightKg
from app.schemas.opportunity import OpportunityOut


class TodayEntryIn(BaseModel):
    """Create or update today's entry. Weight can be left empty until you weigh in."""

    model_config = ConfigDict(extra="forbid")

    pomodoros: Pomodoros
    weight_kg: WeightKg | None = None
    # Optional; if sent it must be today, otherwise the request is rejected.
    entry_date: date | None = None


class EntryPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")

    pomodoros: Pomodoros | None = None
    weight_kg: WeightKg | None = None


MissingItem = Literal["pomodoros", "opportunity", "weight"]


class MinimumStatus(BaseModel):
    met: bool
    done: int
    total: int
    missing: list[MissingItem]
    pomodoros_required: int


class EntryOut(BaseModel):
    entry_date: date
    exists: bool
    pomodoros: int
    hours: float
    weight_kg: Decimal | None
    opportunities: list[OpportunityOut]
    minimum: MinimumStatus
    deleted_at: str | None = None

    @field_serializer("weight_kg")
    def _weight_as_number(self, value: Decimal | None) -> float | None:
        return float(value) if value is not None else None


class TodayOut(BaseModel):
    entry: EntryOut
    last_weight_kg: float | None


DayStatus = Literal["met", "missed", "today"]


class HistoryRow(BaseModel):
    entry_date: date
    status: DayStatus
    exists: bool
    pomodoros: int
    hours: float
    weight_kg: float | None
    opportunity_titles: list[str]


class HistoryOut(BaseModel):
    rows: list[HistoryRow]


class DeletedEntry(BaseModel):
    entry_date: date
    deleted_at: str
    restorable_until: date
    pomodoros: int
    weight_kg: float | None
