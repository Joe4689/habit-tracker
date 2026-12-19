from datetime import timedelta

from fastapi.testclient import TestClient

from tests.conftest import TODAY, at, meet_minimum


def test_history_includes_missed_days_newest_first(ready: TestClient, clock) -> None:  # type: ignore[no-untyped-def]
    at(clock, TODAY - timedelta(days=2))
    meet_minimum(ready)
    at(clock, TODAY)
    ready.put("entries/today", json={"pomodoros": 1})
    rows = ready.get(
        "entries", params={"from": str(TODAY - timedelta(days=3)), "to": str(TODAY)}
    ).json()["rows"]
    assert [(r["entry_date"], r["status"], r["exists"]) for r in rows] == [
        (str(TODAY), "today", True),
        (str(TODAY - timedelta(days=1)), "missed", False),
        (str(TODAY - timedelta(days=2)), "met", True),
        (str(TODAY - timedelta(days=3)), "missed", False),
    ]
    assert rows[2]["opportunity_titles"] == ["Junior ML role at Acme"]
    assert rows[2]["hours"] == 1.5


def test_history_starts_at_start_date_and_filters(ready: TestClient) -> None:
    rows = ready.get("entries", params={"from": "2020-01-01"}).json()["rows"]
    assert rows[-1]["entry_date"] == str(TODAY - timedelta(days=10))
    assert len(rows) == 11
    met = ready.get("entries", params={"from": "2020-01-01", "status": "met"}).json()["rows"]
    assert met == []
    missed = ready.get("entries", params={"from": "2020-01-01", "status": "missed"}).json()["rows"]
    assert len(missed) == 10  # Today is "today", not missed.


def test_default_history_is_current_month(ready: TestClient) -> None:
    rows = ready.get("entries").json()["rows"]
    assert all(r["entry_date"].startswith(str(TODAY)[:7]) for r in rows)


def test_edit_past_entry_same_validation(ready: TestClient, clock) -> None:  # type: ignore[no-untyped-def]
    day = TODAY - timedelta(days=1)
    at(clock, day)
    ready.put("entries/today", json={"pomodoros": 1, "weight_kg": 80})
    at(clock, TODAY)
    assert ready.patch(f"entries/{day}", json={"pomodoros": -2}).status_code == 422
    assert ready.patch(f"entries/{day}", json={"weight_kg": 500}).status_code == 422
    r = ready.patch(f"entries/{day}", json={"pomodoros": 4, "weight_kg": 81})
    assert r.status_code == 200
    assert r.json()["pomodoros"] == 4
    assert ready.get(f"entries/{day}").json()["weight_kg"] == 81.0


def test_missed_days_cannot_be_created(ready: TestClient) -> None:
    day = TODAY - timedelta(days=1)
    r = ready.patch(f"entries/{day}", json={"pomodoros": 4})
    assert r.status_code == 404
    assert "Missed days can't be filled in" in r.json()["error"]["message"]


def test_soft_delete_and_restore(ready: TestClient, clock) -> None:  # type: ignore[no-untyped-def]
    day = TODAY - timedelta(days=1)
    at(clock, day)
    meet_minimum(ready)
    at(clock, TODAY)
    assert ready.delete(f"entries/{day}").status_code == 204
    assert ready.get(f"entries/{day}").status_code == 404
    deleted = ready.get("entries/deleted").json()
    assert deleted[0]["entry_date"] == str(day)
    assert deleted[0]["restorable_until"] == str(TODAY + timedelta(days=30))
    restored = ready.post(f"entries/{day}/restore").json()
    assert restored["minimum"]["met"] is True
    assert len(restored["opportunities"]) == 1


def test_restore_expires_after_30_days(ready: TestClient, clock) -> None:  # type: ignore[no-untyped-def]
    day = TODAY - timedelta(days=1)
    at(clock, day)
    ready.put("entries/today", json={"pomodoros": 1})
    at(clock, TODAY)
    ready.delete(f"entries/{day}")
    at(clock, TODAY + timedelta(days=31))
    assert ready.get("entries/deleted").json() == []
    assert ready.post(f"entries/{day}/restore").status_code == 410


def test_deleting_today_then_saving_again(ready: TestClient) -> None:
    meet_minimum(ready)
    ready.delete(f"entries/{TODAY}")
    body = ready.put("entries/today", json={"pomodoros": 1}).json()
    assert body["entry"]["pomodoros"] == 1
    assert body["entry"]["opportunities"] == []
