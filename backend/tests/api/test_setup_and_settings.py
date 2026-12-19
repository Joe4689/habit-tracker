from datetime import timedelta

from fastapi.testclient import TestClient

from tests.conftest import TODAY


def test_first_run_needs_setup(client: TestClient) -> None:
    assert client.get("setup").json() == {"done": False, "today": str(TODAY)}
    r = client.put("entries/today", json={"pomodoros": 1})
    assert r.status_code == 409
    assert r.json()["error"]["code"] == "setup_required"


def test_setup_saves_start_date_and_theme(client: TestClient) -> None:
    r = client.post("setup", json={"start_date": str(TODAY), "theme": "light-red"})
    assert r.status_code == 200
    assert client.get("setup").json()["done"] is True
    settings = client.get("settings").json()
    assert settings["start_date"] == str(TODAY)
    assert settings["theme"] == "light-red"


def test_start_date_cannot_be_in_future(client: TestClient) -> None:
    r = client.post("setup", json={"start_date": str(TODAY + timedelta(days=1))})
    assert r.status_code == 422
    assert r.json()["error"]["fields"]["start_date"] == "The start date cannot be in the future."


def test_settings_defaults(ready: TestClient) -> None:
    s = ready.get("settings").json()
    assert s["theme"] == "dark"
    assert s["reminder_time"] == "20:00"
    assert s["alarm_time"] == "22:00"
    assert s["autostart"] is True
    assert s["minimums"] == {"pomodoros": 3, "opportunities": 1, "weight": True}


def test_settings_patch_persists(ready: TestClient) -> None:
    r = ready.patch("settings", json={"theme": "light", "reminder_time": "19:30"})
    assert r.status_code == 200
    s = ready.get("settings").json()
    assert (s["theme"], s["reminder_time"]) == ("light", "19:30")


def test_settings_rejects_bad_time_and_theme(ready: TestClient) -> None:
    r = ready.patch("settings", json={"reminder_time": "25:00"})
    assert r.status_code == 422
    assert r.json()["error"]["fields"]["reminder_time"] == "Enter a time like 20:00."
    assert ready.patch("settings", json={"theme": "neon"}).status_code == 422


def test_changing_start_date_keeps_entries(ready: TestClient) -> None:
    ready.put("entries/today", json={"pomodoros": 2})
    assert ready.patch("settings", json={"start_date": str(TODAY)}).status_code == 200
    assert ready.get("entries/today").json()["entry"]["pomodoros"] == 2


def test_unknown_fields_rejected(ready: TestClient) -> None:
    assert ready.patch("settings", json={"colour": "red"}).status_code == 422
