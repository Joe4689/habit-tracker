from __future__ import annotations

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import AppSetting


class SettingsRepository:
    def __init__(self, session: Session) -> None:
        self.s = session

    def all(self) -> dict[str, Any]:
        return {row.key: row.value for row in self.s.scalars(select(AppSetting))}

    def get(self, key: str) -> Any:
        row = self.s.get(AppSetting, key)
        return row.value if row else None

    def set(self, key: str, value: Any) -> None:
        row = self.s.get(AppSetting, key)
        if row is None:
            self.s.add(AppSetting(key=key, value=value))
        else:
            row.value = value
        self.s.flush()
