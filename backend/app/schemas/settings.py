from __future__ import annotations

from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

Theme = Literal["dark", "light", "light-red"]
AlarmSound = Literal["chime", "bell", "pulse"]
TimeOfDay = Annotated[str, Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")]


class Minimums(BaseModel):
    pomodoros: int = 3
    opportunities: int = 1
    weight: bool = True


class SettingsOut(BaseModel):
    start_date: date | None
    theme: Theme
    reminder_time: str
    alarm_time: str
    alarm_sound: AlarmSound
    alarm_volume: int
    autostart: bool
    minimums: Minimums


class SettingsPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")

    start_date: date | None = None
    theme: Theme | None = None
    reminder_time: TimeOfDay | None = None
    alarm_time: TimeOfDay | None = None
    alarm_sound: AlarmSound | None = None
    alarm_volume: Annotated[int, Field(ge=0, le=100)] | None = None
    autostart: bool | None = None


class SetupStatus(BaseModel):
    done: bool
    today: date


class SetupIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    start_date: date
    theme: Theme = "dark"
