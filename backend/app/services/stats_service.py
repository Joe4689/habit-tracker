"""Streaks and chart series."""

from __future__ import annotations

from datetime import date, timedelta

from sqlalchemy.orm import Session

from app.core.clock import Clock
from app.repositories.entry_repo import EntryRepository
from app.schemas.stats import (
    PomodoroPoint,
    PomodoroSeries,
    Range,
    SummaryOut,
    WeightPoint,
    WeightSeries,
)
from app.services import minimum
from app.services.entry_service import days_between, hours_for
from app.services.settings_service import SettingsService

RANGE_DAYS: dict[str, int] = {"7d": 7, "30d": 30, "90d": 90}


def streaks(days: list[date], met: set[date], today: date) -> tuple[int, int]:
    """Return (current, longest). Today only counts once it is met; it never breaks a streak."""
    longest = run = 0
    for day in days:
        if day in met:
            run += 1
            longest = max(longest, run)
        elif day != today:
            run = 0
    current = 0
    cursor = today if today in met else today - timedelta(days=1)
    while cursor in met:
        current += 1
        cursor -= timedelta(days=1)
    return current, longest


class StatsService:
    def __init__(self, session: Session, clock: Clock) -> None:
        self.clock = clock
        self.repo = EntryRepository(session)
        self.settings = SettingsService(session, clock)

    def _window(self, rng: Range) -> tuple[date, date] | None:
        start_date = self.settings.start_date()
        if start_date is None:
            return None
        today = self.clock.today()
        if rng == "all":
            return start_date, today
        return max(start_date, today - timedelta(days=RANGE_DAYS[rng] - 1)), today

    def summary(self, rng: Range) -> SummaryOut:
        empty = SummaryOut(
            range=rng,
            current_streak=0,
            longest_streak=0,
            days_met=0,
            days_counted=0,
            met_rate=0.0,
            total_pomodoros=0,
            total_hours=0.0,
        )
        window = self._window(rng)
        start_date = self.settings.start_date()
        if window is None or start_date is None:
            return empty
        today = self.clock.today()
        minimums = self.settings.minimums()

        # Streaks always look at the whole history since the start date.
        all_entries = self.repo.in_range(start_date, today)
        met_all = {e.entry_date for e in all_entries if minimum.evaluate(e, minimums).met}
        current, longest = streaks(days_between(start_date, today), met_all, today)

        start, end = window
        in_window = [e for e in all_entries if start <= e.entry_date <= end]
        days = days_between(start, end)
        days_met = sum(1 for d in days if d in met_all)
        # Today is not counted as a missed day until it is over.
        days_counted = len(days) - (0 if today in met_all else 1)
        total = sum(e.pomodoros for e in in_window)
        return SummaryOut(
            range=rng,
            current_streak=current,
            longest_streak=longest,
            days_met=days_met,
            days_counted=max(days_counted, 0),
            met_rate=round(days_met / days_counted, 3) if days_counted > 0 else 0.0,
            total_pomodoros=total,
            total_hours=hours_for(total),
        )

    def weight(self, rng: Range) -> WeightSeries:
        window = self._window(rng)
        if window is None:
            return WeightSeries(points=[])
        start, end = window
        # Load 6 extra days so the first points have a full 7-day average.
        entries = self.repo.in_range(start - timedelta(days=6), end)
        weights = {e.entry_date: float(e.weight_kg) for e in entries if e.weight_kg is not None}
        points: list[WeightPoint] = []
        for day in days_between(start, end):
            recent = [
                weights[d] for d in days_between(day - timedelta(days=6), day) if d in weights
            ]
            points.append(
                WeightPoint(
                    entry_date=day,
                    weight_kg=weights.get(day),
                    moving_avg_7d=round(sum(recent) / len(recent), 2) if recent else None,
                )
            )
        return WeightSeries(points=points)

    def pomodoros(self, rng: Range) -> PomodoroSeries:
        minimums = self.settings.minimums()
        window = self._window(rng)
        if window is None:
            return PomodoroSeries(minimum=minimums.pomodoros, points=[])
        start, end = window
        counts: dict[date, int] = {
            e.entry_date: e.pomodoros for e in self.repo.in_range(start, end)
        }
        return PomodoroSeries(
            minimum=minimums.pomodoros,
            points=[
                PomodoroPoint(entry_date=d, pomodoros=counts.get(d, 0))
                for d in days_between(start, end)
            ],
        )
