"""An injectable clock so business rules can be tested at any date and time."""

from __future__ import annotations

from datetime import date, datetime


class Clock:
    """Uses the computer's local time (Windows clock), as naive datetimes."""

    def now(self) -> datetime:
        return datetime.now().replace(microsecond=0)

    def today(self) -> date:
        return self.now().date()


class FixedClock(Clock):
    """A clock that only moves when told to. Used by tests."""

    def __init__(self, at: datetime) -> None:
        self._at = at

    def now(self) -> datetime:
        return self._at

    def set(self, at: datetime) -> None:
        self._at = at
