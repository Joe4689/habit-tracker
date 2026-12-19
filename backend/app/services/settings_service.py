"""App settings, first-run setup and the daily minimum (kept in settings, not code)."""

from __future__ import annotations

from datetime import date
from typing import Any

from sqlalchemy.orm import Session

from app.core.clock import Clock
from app.core.errors import ApiError
from app.repositories.settings_repo import SettingsRepository
from app.schemas.messages import FIELD_MESSAGES
from app.schemas.settings import Minimums, SettingsOut, SettingsPatch, SetupIn

DEFAULTS: dict[str, Any] = {
    "start_date": None,
    "theme": "dark",
    "reminder_time": "20:00",
    "alarm_time": "22:00",
    "alarm_sound": "chime",
    "alarm_volume": 70,
    "autostart": True,
    "minimums": {"pomodoros": 3, "opportunities": 1, "weight": True},
}


class SettingsService:
    def __init__(self, session: Session, clock: Clock) -> None:
        self.repo = SettingsRepository(session)
        self.clock = clock

    def get(self) -> SettingsOut:
        values = {**DEFAULTS, **self.repo.all()}
        return SettingsOut.model_validate(values)

    def is_setup_done(self) -> bool:
        return self.repo.get("start_date") is not None

    def start_date(self) -> date | None:
        return self.get().start_date

    def minimums(self) -> Minimums:
        return self.get().minimums

    def setup(self, data: SetupIn) -> SettingsOut:
        self._check_start_date(data.start_date)
        self.repo.set("start_date", data.start_date.isoformat())
        self.repo.set("theme", data.theme)
        return self.get()

    def update(self, patch: SettingsPatch) -> SettingsOut:
        changes = patch.model_dump(exclude_unset=True, exclude_none=True)
        if "start_date" in changes:
            self._check_start_date(changes["start_date"])
            # Changing the start date never deletes entries; it only moves the window.
            changes["start_date"] = changes["start_date"].isoformat()
        for key, value in changes.items():
            self.repo.set(key, value)
        return self.get()

    def _check_start_date(self, value: date) -> None:
        if value > self.clock.today():
            msg = FIELD_MESSAGES["start_date"]
            raise ApiError(422, "validation_error", msg, {"start_date": msg})
