"""Check-in rules: today only, one entry per day, soft delete with 30-day restore."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Literal

from sqlalchemy.orm import Session

from app.core.clock import Clock
from app.core.errors import ApiError
from app.models import DailyEntry
from app.repositories.entry_repo import EntryRepository
from app.schemas.entry import (
    DeletedEntry,
    EntryOut,
    EntryPatch,
    HistoryOut,
    HistoryRow,
    TodayEntryIn,
    TodayOut,
)
from app.schemas.messages import FIELD_MESSAGES
from app.schemas.opportunity import OpportunityIn, OpportunityOut
from app.schemas.settings import Minimums
from app.services import minimum
from app.services.opportunity_service import OpportunityService, to_out
from app.services.settings_service import SettingsService

RESTORE_DAYS = 30
MINUTES_PER_POMODORO = 30


def hours_for(pomodoros: int) -> float:
    return pomodoros * MINUTES_PER_POMODORO / 60


def days_between(start: date, end: date) -> list[date]:
    return [start + timedelta(days=i) for i in range((end - start).days + 1)]


class EntryService:
    def __init__(self, session: Session, clock: Clock) -> None:
        self.s = session
        self.clock = clock
        self.repo = EntryRepository(session)
        self.settings = SettingsService(session, clock)
        self.opportunities = OpportunityService(session, clock)

    # ---- Today -------------------------------------------------------------

    def today(self) -> TodayOut:
        today = self.clock.today()
        entry = self.repo.by_date(today)
        last = self.repo.last_weight_before(today)
        return TodayOut(
            entry=self._to_out(entry, today, self.settings.minimums()),
            last_weight_kg=float(last) if last is not None else None,
        )

    def upsert_today(self, data: TodayEntryIn) -> TodayOut:
        today = self.clock.today()
        if data.entry_date is not None and data.entry_date != today:
            msg = FIELD_MESSAGES["entry_date"]
            raise ApiError(422, "validation_error", msg, {"entry_date": msg})
        entry = self._today_entry(today)
        entry.pomodoros = data.pomodoros
        if "weight_kg" in data.model_fields_set:
            entry.weight_kg = data.weight_kg
        self.s.flush()
        return self.today()

    def increment_pomodoros(self) -> TodayOut:
        entry = self._today_entry(self.clock.today())
        entry.pomodoros += 1
        self.s.flush()
        return self.today()

    def add_opportunity_today(self, data: OpportunityIn) -> OpportunityOut:
        entry = self._today_entry(self.clock.today())
        opp = self.opportunities.create(entry, data)
        return to_out(opp, self.clock.today())

    def _today_entry(self, today: date) -> DailyEntry:
        self._require_started(today)
        entry = self.repo.by_date(today, include_deleted=True)
        if entry is None:
            return self.repo.create(today)
        if entry.deleted_at is not None:
            # Today's entry was deleted earlier; saving again brings the day back fresh.
            entry.deleted_at = None
            entry.pomodoros = 0
            entry.weight_kg = None
        return entry

    def _require_started(self, day: date) -> None:
        start = self.settings.start_date()
        if start is None:
            raise ApiError(409, "setup_required", "Pick a start date first.")
        if day < start:
            msg = "This day is before your tracking start date."
            raise ApiError(422, "validation_error", msg, {"entry_date": msg})

    # ---- Past days ---------------------------------------------------------

    def get(self, day: date) -> EntryOut:
        return self._to_out(self._require(day), day, self.settings.minimums())

    def update(self, day: date, patch: EntryPatch) -> EntryOut:
        entry = self._require(day)
        if patch.pomodoros is not None:
            entry.pomodoros = patch.pomodoros
        if "weight_kg" in patch.model_fields_set:
            entry.weight_kg = patch.weight_kg
        self.s.flush()
        return self._to_out(entry, day, self.settings.minimums())

    def delete(self, day: date) -> None:
        entry = self._require(day)
        now = self.clock.now()
        entry.deleted_at = now
        for opp in entry.opportunities:
            if opp.deleted_at is None:
                opp.deleted_at = now
        self.s.flush()

    def restore(self, day: date) -> EntryOut:
        entry = self.repo.by_date(day, include_deleted=True)
        if entry is None or entry.deleted_at is None:
            raise ApiError(404, "not_found", "There is no deleted check-in for that day.")
        if entry.deleted_at < self.clock.now() - timedelta(days=RESTORE_DAYS):
            raise ApiError(410, "expired", "This check-in was deleted more than 30 days ago.")
        deleted_at = entry.deleted_at
        entry.deleted_at = None
        for opp in entry.opportunities:
            if opp.deleted_at == deleted_at:
                opp.deleted_at = None
        self.s.flush()
        return self._to_out(entry, day, self.settings.minimums())

    def recently_deleted(self) -> list[DeletedEntry]:
        since = self.clock.now() - timedelta(days=RESTORE_DAYS)
        return [
            DeletedEntry(
                entry_date=e.entry_date,
                deleted_at=e.deleted_at.isoformat() if e.deleted_at else "",
                restorable_until=(e.deleted_at + timedelta(days=RESTORE_DAYS)).date()
                if e.deleted_at
                else self.clock.today(),
                pomodoros=e.pomodoros,
                weight_kg=float(e.weight_kg) if e.weight_kg is not None else None,
            )
            for e in self.repo.deleted_since(since)
        ]

    def purge_expired(self) -> int:
        return self.repo.purge_deleted_before(self.clock.now() - timedelta(days=RESTORE_DAYS))

    def _require(self, day: date) -> DailyEntry:
        entry = self.repo.by_date(day)
        if entry is None:
            raise ApiError(
                404,
                "not_found",
                "There is no check-in for that day. Missed days can't be filled in.",
            )
        return entry

    # ---- History -----------------------------------------------------------

    def history(
        self,
        start: date | None,
        end: date | None,
        status: Literal["met", "missed"] | None = None,
    ) -> HistoryOut:
        today = self.clock.today()
        tracking_start = self.settings.start_date()
        if tracking_start is None:
            return HistoryOut(rows=[])
        start = max(start or today.replace(day=1), tracking_start)
        end = min(end or today, today)
        if start > end:
            return HistoryOut(rows=[])

        minimums = self.settings.minimums()
        by_day = {e.entry_date: e for e in self.repo.in_range(start, end)}
        rows: list[HistoryRow] = []
        for day in reversed(days_between(start, end)):
            row = self._history_row(day, by_day.get(day), today, minimums)
            if status is None or row.status == status:
                rows.append(row)
        return HistoryOut(rows=rows)

    def _history_row(
        self, day: date, entry: DailyEntry | None, today: date, minimums: Minimums
    ) -> HistoryRow:
        met = minimum.evaluate(entry, minimums).met
        day_status: Literal["met", "missed", "today"] = (
            "met" if met else ("today" if day == today else "missed")
        )
        pomodoros = entry.pomodoros if entry else 0
        return HistoryRow(
            entry_date=day,
            status=day_status,
            exists=entry is not None,
            pomodoros=pomodoros,
            hours=hours_for(pomodoros),
            weight_kg=float(entry.weight_kg) if entry and entry.weight_kg is not None else None,
            opportunity_titles=[o.title for o in minimum.live_opportunities(entry)],
        )

    # ---- Mapping -----------------------------------------------------------

    def _to_out(self, entry: DailyEntry | None, day: date, minimums: Minimums) -> EntryOut:
        today = self.clock.today()
        return EntryOut(
            entry_date=day,
            exists=entry is not None,
            pomodoros=entry.pomodoros if entry else 0,
            hours=hours_for(entry.pomodoros if entry else 0),
            weight_kg=entry.weight_kg if entry else None,
            opportunities=[to_out(o, today) for o in minimum.live_opportunities(entry)],
            minimum=minimum.evaluate(entry, minimums),
        )
