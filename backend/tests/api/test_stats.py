from datetime import timedelta

from fastapi.testclient import TestClient

from tests.conftest import TODAY, at, meet_minimum


def _fill(ready: TestClient, clock, days_ago: list[int], weight: float = 80) -> None:  # type: ignore[no-untyped-def]
    for n in days_ago:
        at(clock, TODAY - timedelta(days=n))
        meet_minimum(ready, weight=weight + n)
    at(clock, TODAY)


def test_streaks(ready: TestClient, clock) -> None:  # type: ignore[no-untyped-def]
    _fill(ready, clock, [8, 7, 6, 5, 3, 2, 1])
    s = ready.get("stats/summary", params={"range": "all"}).json()
    assert s["current_streak"] == 3  # Today not met yet, but doesn't break the streak.
    assert s["longest_streak"] == 4
    meet_minimum(ready)
    assert ready.get("stats/summary", params={"range": "all"}).json()["current_streak"] == 4


def test_summary_rates(ready: TestClient, clock) -> None:  # type: ignore[no-untyped-def]
    _fill(ready, clock, [1, 2])
    s = ready.get("stats/summary", params={"range": "7d"}).json()
    assert s["days_met"] == 2
    assert s["days_counted"] == 6
    assert s["total_pomodoros"] == 6
    assert s["total_hours"] == 3.0


def test_weight_series_moving_average(ready: TestClient, clock) -> None:  # type: ignore[no-untyped-def]
    _fill(ready, clock, [2, 1], weight=80)  # weights 82 and 81
    points = ready.get("stats/weight", params={"range": "7d"}).json()["points"]
    assert len(points) == 7
    assert points[-2] == {
        "entry_date": str(TODAY - timedelta(days=1)),
        "weight_kg": 81.0,
        "moving_avg_7d": 81.5,
    }
    assert points[-1]["weight_kg"] is None
    assert points[-1]["moving_avg_7d"] == 81.5
    assert points[0]["moving_avg_7d"] is None


def test_pomodoro_series_has_minimum_line(ready: TestClient, clock) -> None:  # type: ignore[no-untyped-def]
    _fill(ready, clock, [1])
    body = ready.get("stats/pomodoros", params={"range": "30d"}).json()
    assert body["minimum"] == 3
    assert len(body["points"]) == 11  # Clamped to the start date.
    assert body["points"][-2]["pomodoros"] == 3


def test_bad_range(ready: TestClient) -> None:
    assert ready.get("stats/summary", params={"range": "1y"}).status_code == 422
