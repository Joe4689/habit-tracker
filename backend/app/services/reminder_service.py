"""Decides which reminders are due. Electron only shows what this service returns.

Rules:
- Daily reminder at the reminder time if today's minimum is not met.
- 10 PM alarm (alarm time) if the minimum is not met; it can still fire until 23:59
  if the PC was off or asleep at 22:00. Snooze 15 minutes, at most 3 times.
- Open/Applied opportunities: 3 days and 1 day before the deadline at the reminder
  time, and on the deadline day at 09:00.
Each reminder has a unique key, so a restart never repeats or loses one.
"""

from __future__ import annotations

from datetime import date, datetime, time, timedelta

from sqlalchemy.orm import Session

from app.core.clock import Clock
from app.core.errors import ApiError
from app.models import ACTIVE_STATUSES, DailyEntry, Opportunity, Reminder, ReminderKind
from app.repositories.entry_repo import EntryRepository
from app.repositories.opportunity_repo import OpportunityRepository
from app.repositories.reminder_repo import ReminderRepository
from app.schemas.reminder import ReminderOut
from app.schemas.settings import SettingsOut
from app.services import minimum
from app.services.settings_service import SettingsService

SNOOZE_MINUTES = 15
MAX_SNOOZES = 3
DEADLINE_DAY_TIME = time(9, 0)

_DEADLINE_KINDS: dict[int, ReminderKind] = {
    3: ReminderKind.DEADLINE_3D,
    1: ReminderKind.DEADLINE_1D,
    0: ReminderKind.DEADLINE_DAY,
}


def parse_time(value: str) -> time:
    hours, minutes = value.split(":")
    return time(int(hours), int(minutes))


class ReminderService:
    def __init__(self, session: Session, clock: Clock) -> None:
        self.s = session
        self.clock = clock
        self.repo = ReminderRepository(session)
        self.entries = EntryRepository(session)
        self.opps = OpportunityRepository(session)
        self.settings = SettingsService(session, clock)

    # ---- Scheduling --------------------------------------------------------

    def generate(self) -> int:
        """Create every reminder that has become due today. Safe to call any number of times."""
        settings = self.settings.get()
        if settings.start_date is None:
            return 0
        now = self.clock.now()
        today = now.date()
        created = 0

        if today >= settings.start_date:
            entry = self.entries.by_date(today)
            if not minimum.evaluate(entry, settings.minimums).met:
                created += self._ensure(
                    ReminderKind.DAILY, f"daily:{today}", today, settings.reminder_time, now
                )
                created += self._ensure(
                    ReminderKind.ALARM, f"alarm:{today}", today, settings.alarm_time, now
                )

        for opp in self.opps.list(
            [s.value for s in ACTIVE_STATUSES], due_from=today, due_before=today + timedelta(days=3)
        ):
            kind = _DEADLINE_KINDS.get((opp.deadline - today).days)
            if kind is None:
                continue
            at = "09:00" if kind == ReminderKind.DEADLINE_DAY else settings.reminder_time
            created += self._ensure(kind, f"{kind.value}:{opp.id}:{today}", today, at, now, opp.id)
        return created

    def _ensure(
        self,
        kind: ReminderKind,
        key: str,
        day: date,
        at: str,
        now: datetime,
        opportunity_id: int | None = None,
    ) -> int:
        due_at = datetime.combine(day, parse_time(at))
        if now < due_at or self.repo.exists(key):
            return 0
        self.repo.add(
            Reminder(kind=kind.value, dedupe_key=key, due_at=due_at, opportunity_id=opportunity_id)
        )
        return 1

    # ---- Delivery ----------------------------------------------------------

    def due(self) -> list[ReminderOut]:
        """Reminders to show now. Ones that no longer apply are closed silently."""
        self.generate()
        now = self.clock.now()
        today = now.date()
        settings = self.settings.get()
        entry = self.entries.by_date(today)
        met = minimum.evaluate(entry, settings.minimums).met

        out: list[ReminderOut] = []
        start_of_day = datetime.combine(today, time.min)
        for reminder in self.repo.pending(start_of_day, now):
            view = self._present(reminder, entry, met, settings)
            if view is None:
                reminder.fired_at = now  # Nothing to say any more; never show it.
            else:
                out.append(view)
        self.s.flush()
        return out

    def _present(
        self, r: Reminder, entry: DailyEntry | None, met: bool, settings: SettingsOut
    ) -> ReminderOut | None:
        kind = ReminderKind(r.kind)
        if kind in (ReminderKind.DAILY, ReminderKind.ALARM):
            if met:
                return None
            missing = minimum.describe_missing(entry, settings.minimums)
            listed = ", ".join(missing)
            if kind == ReminderKind.DAILY:
                title, body = "Time for your daily check-in", f"Still to do: {listed}."
            else:
                title, body = "Today's minimum isn't met yet", f"Missing: {listed}."
            return self._view(r, title, body, urgent=kind == ReminderKind.ALARM, missing=missing)

        opp = self.opps.get(r.opportunity_id) if r.opportunity_id else None
        if opp is None or opp.status not in {s.value for s in ACTIVE_STATUSES}:
            return None
        return self._deadline_view(r, kind, opp)

    def _deadline_view(self, r: Reminder, kind: ReminderKind, opp: Opportunity) -> ReminderOut:
        when = {
            ReminderKind.DEADLINE_3D: "in 3 days",
            ReminderKind.DEADLINE_1D: "tomorrow",
            ReminderKind.DEADLINE_DAY: "today",
        }[kind]
        title = f"Deadline {when}: {opp.title}"
        body = f"Due {opp.deadline:%a %d %b}. Status: {opp.status}."
        return self._view(r, title, body, urgent=kind == ReminderKind.DEADLINE_DAY)

    def _view(
        self, r: Reminder, title: str, body: str, *, urgent: bool, missing: list[str] | None = None
    ) -> ReminderOut:
        return ReminderOut(
            id=r.id,
            kind=ReminderKind(r.kind),
            title=title,
            body=body,
            due_at=r.due_at,
            urgent=urgent,
            opportunity_id=r.opportunity_id,
            missing=missing or [],
            snoozed_count=r.snoozed_count,
            can_snooze=r.kind == ReminderKind.ALARM.value and r.snoozed_count < MAX_SNOOZES,
        )

    def ack(self, reminder_id: int) -> None:
        reminder = self._require(reminder_id)
        if reminder.fired_at is None:
            reminder.fired_at = self.clock.now()
        self.s.flush()

    def snooze(self, reminder_id: int) -> datetime:
        reminder = self._require(reminder_id)
        if reminder.kind != ReminderKind.ALARM.value:
            raise ApiError(409, "not_snoozable", "Only the evening alarm can be snoozed.")
        if reminder.snoozed_count >= MAX_SNOOZES:
            raise ApiError(409, "snooze_limit", "You've already snoozed 3 times tonight.")
        now = self.clock.now()
        reminder.snoozed_count += 1
        reminder.due_at = now + timedelta(minutes=SNOOZE_MINUTES)
        reminder.fired_at = None
        self.s.flush()
        return reminder.due_at

    def _require(self, reminder_id: int) -> Reminder:
        reminder = self.repo.get(reminder_id)
        if reminder is None:
            raise ApiError(404, "not_found", "That reminder no longer exists.")
        return reminder
