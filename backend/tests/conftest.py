"""Shared fixtures: a fresh SQLite file per test (migrated by Alembic) and a frozen clock."""

from __future__ import annotations

from collections.abc import Iterator
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.core.clock import FixedClock
from app.core.config import Config
from app.main import create_app

NOW = datetime(2026, 12, 18, 12, 0)
TODAY = NOW.date()


@pytest.fixture
def clock() -> FixedClock:
    return FixedClock(NOW)


@pytest.fixture
def config(tmp_path: Path) -> Config:
    return Config(data_dir=tmp_path, host="127.0.0.1", port=0, token="", watch_stdin=False)


@pytest.fixture
def client(config: Config, clock: FixedClock) -> Iterator[TestClient]:
    app = create_app(config, clock, run_scheduler=False, log_to_file=False)
    with TestClient(app) as c:
        c.base_url = c.base_url.join("/api/v1/")  # type: ignore[assignment]
        yield c


@pytest.fixture
def ready(client: TestClient) -> TestClient:
    """A client whose first-run setup is done, tracking from 10 days ago."""
    r = client.post("setup", json={"start_date": str(TODAY - timedelta(days=10))})
    assert r.status_code == 200, r.text
    return client


def opportunity(**overrides: Any) -> dict[str, Any]:
    data: dict[str, Any] = {
        "title": "Junior ML role at Acme",
        "note": "Found on LinkedIn.\nLooks like a good fit.",
        "conditions": "2 years Python, portfolio",
        "link": "https://example.com/jobs/1",
        "deadline": str(TODAY + timedelta(days=7)),
    }
    data.update(overrides)
    return data


def meet_minimum(c: TestClient, weight: float = 82.45) -> None:
    assert c.put("entries/today", json={"pomodoros": 3, "weight_kg": weight}).status_code == 200
    assert c.post("entries/today/opportunities", json=opportunity()).status_code == 201


def at(clock: FixedClock, day: date, hour: int = 12, minute: int = 0) -> None:
    clock.set(datetime(day.year, day.month, day.day, hour, minute))
