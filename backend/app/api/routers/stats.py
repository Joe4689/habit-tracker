from __future__ import annotations

from fastapi import APIRouter

from app.api.deps import ClockDep, SessionDep
from app.schemas.stats import PomodoroSeries, Range, SummaryOut, WeightSeries
from app.services.stats_service import StatsService

router = APIRouter(prefix="/stats", tags=["stats"])


@router.get("/summary")
def summary(session: SessionDep, clock: ClockDep, range: Range = "30d") -> SummaryOut:
    return StatsService(session, clock).summary(range)


@router.get("/weight")
def weight(session: SessionDep, clock: ClockDep, range: Range = "30d") -> WeightSeries:
    return StatsService(session, clock).weight(range)


@router.get("/pomodoros")
def pomodoros(session: SessionDep, clock: ClockDep, range: Range = "30d") -> PomodoroSeries:
    return StatsService(session, clock).pomodoros(range)
