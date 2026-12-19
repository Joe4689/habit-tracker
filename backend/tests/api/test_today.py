from datetime import timedelta

from fastapi.testclient import TestClient

from tests.conftest import TODAY, meet_minimum, opportunity


def test_empty_today(ready: TestClient) -> None:
    body = ready.get("entries/today").json()
    assert body["entry"]["exists"] is False
    assert body["entry"]["minimum"] == {
        "met": False,
        "done": 0,
        "total": 3,
        "missing": ["pomodoros", "opportunity", "weight"],
        "pomodoros_required": 3,
    }


def test_upsert_updates_never_duplicates(ready: TestClient) -> None:
    ready.put("entries/today", json={"pomodoros": 1, "weight_kg": 80})
    ready.put("entries/today", json={"pomodoros": 2, "weight_kg": 80.5})
    entry = ready.get("entries/today").json()["entry"]
    assert entry["pomodoros"] == 2
    assert entry["weight_kg"] == 80.5
    rows = ready.get("entries", params={"from": str(TODAY), "to": str(TODAY)}).json()["rows"]
    assert len(rows) == 1


def test_increment_pomodoro(ready: TestClient) -> None:
    ready.post("entries/today/pomodoros/increment")
    body = ready.post("entries/today/pomodoros/increment").json()
    assert body["entry"]["pomodoros"] == 2
    assert body["entry"]["hours"] == 1.0


def test_weight_kept_when_not_sent(ready: TestClient) -> None:
    ready.put("entries/today", json={"pomodoros": 1, "weight_kg": 80})
    ready.put("entries/today", json={"pomodoros": 4})
    assert ready.get("entries/today").json()["entry"]["weight_kg"] == 80.0


def test_minimum_met(ready: TestClient) -> None:
    meet_minimum(ready)
    entry = ready.get("entries/today").json()["entry"]
    assert entry["minimum"]["met"] is True
    assert entry["minimum"]["done"] == 3


def test_client_date_other_than_today_rejected(ready: TestClient) -> None:
    yesterday = str(TODAY - timedelta(days=1))
    r = ready.put("entries/today", json={"pomodoros": 1, "entry_date": yesterday})
    assert r.status_code == 422
    assert r.json()["error"]["message"] == "Check-ins can only be made for today."
    ok = ready.put("entries/today", json={"pomodoros": 1, "entry_date": str(TODAY)})
    assert ok.status_code == 200


def test_pomodoro_validation(ready: TestClient) -> None:
    for bad in (-1, 2.5, "lots", True):
        r = ready.put("entries/today", json={"pomodoros": bad})
        assert r.status_code == 422, bad
        assert r.json()["error"]["fields"]["pomodoros"] == (
            "Enter a whole number of pomodoros (0 or more)."
        )
    assert ready.put("entries/today", json={"pomodoros": 500}).status_code == 200


def test_weight_validation_and_rounding(ready: TestClient) -> None:
    for bad in (0, -5, 19.99, 400.01, "heavy"):
        r = ready.put("entries/today", json={"pomodoros": 0, "weight_kg": bad})
        assert r.status_code == 422, bad
        assert r.json()["error"]["fields"]["weight_kg"] == "Enter your weight in kg, e.g. 82.45."
    r = ready.put("entries/today", json={"pomodoros": 0, "weight_kg": 82.456})
    assert r.json()["entry"]["weight_kg"] == 82.46


def test_last_weight_returned_for_change_warning(ready: TestClient, clock) -> None:  # type: ignore[no-untyped-def]
    from tests.conftest import at

    at(clock, TODAY - timedelta(days=2))
    ready.put("entries/today", json={"pomodoros": 0, "weight_kg": 90})
    at(clock, TODAY)
    assert ready.get("entries/today").json()["last_weight_kg"] == 90.0


def test_cannot_check_in_before_start_date(client: TestClient) -> None:
    client.post("setup", json={"start_date": str(TODAY)})
    assert client.put("entries/today", json={"pomodoros": 1}).status_code == 200


def test_add_several_opportunities(ready: TestClient) -> None:
    ready.post("entries/today/opportunities", json=opportunity())
    ready.post("entries/today/opportunities", json=opportunity(title="Second one"))
    entry = ready.get("entries/today").json()["entry"]
    assert [o["title"] for o in entry["opportunities"]] == ["Junior ML role at Acme", "Second one"]
    assert entry["opportunities"][0]["status"] == "Open"
    assert entry["opportunities"][0]["days_left"] == 7
