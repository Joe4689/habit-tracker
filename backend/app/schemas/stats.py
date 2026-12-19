from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import BaseModel

Range = Literal["7d", "30d", "90d", "all"]


class SummaryOut(BaseModel):
    range: Range
    current_streak: int
    longest_streak: int
    days_met: int
    days_counted: int
    met_rate: float
    total_pomodoros: int
    total_hours: float


class WeightPoint(BaseModel):
    entry_date: date
    weight_kg: float | None
    moving_avg_7d: float | None


class PomodoroPoint(BaseModel):
    entry_date: date
    pomodoros: int


class WeightSeries(BaseModel):
    points: list[WeightPoint]


class PomodoroSeries(BaseModel):
    minimum: int
    points: list[PomodoroPoint]
