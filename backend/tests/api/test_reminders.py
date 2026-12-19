from datetime import timedelta

from fastapi.testclient import TestClient

from tests.conftest import TODAY, at, meet_minimum, opportunity


def kinds(c: TestClient) -> list[str]:
    return [r["kind"] for r in c.get("reminders/due").json()]


def test_daily_reminder_at_reminder_time_when_not_met(ready: TestClient, clock) -> None:  # type: ignore[no-untyped-def]
    at(clock, TODAY, 19, 59)
    assert kinds(ready) == []
    at(clock, TODAY, 20, 0)
    due = ready.get("reminders/due").json()
    assert [r["kind"] for r in due] == ["daily"]
    assert due[0]["body"] == "Still to do: 3 more pomodoros, today's opportunity, your weight."


def test_no_daily_reminder_once_met(ready: TestClient, clock) -> None:  # type: ignore[no-untyped-def]
    meet_minimum(ready)
    at(clock, TODAY, 20, 30)
    assert kinds(ready) == []


def test_reminder_closed_if_minimum_met_before_shown(ready: TestClient, clock) -> None:  # type: ignore[no-untyped-def]
    at(clock, TODAY, 20, 1)
    meet_minimum(ready)
    assert kinds(ready) == []


def test_ack_makes_it_idempotent(ready: TestClient, clock) -> None:  # type: ignore[no-untyped-def]
    at(clock, TODAY, 20, 0)
    rid = ready.get("reminders/due").json()[0]["id"]
    assert ready.post(f"reminders/{rid}/ack").status_code == 204
    at(clock, TODAY, 20, 5)
    assert kinds(ready) == []


def test_alarm_at_22_lists_missing_items(ready: TestClient, clock) -> None:  # type: ignore[no-untyped-def]
    ready.put("entries/today", json={"pomodoros": 3})
    at(clock, TODAY, 22, 0)
    due = {r["kind"]: r for r in ready.get("reminders/due").json()}
    alarm = due["alarm"]
    assert alarm["missing"] == ["today's opportunity", "your weight"]
    assert alarm["urgent"] is True
    assert alarm["can_snooze"] is True


def test_alarm_not_fired_when_met(ready: TestClient, clock) -> None:  # type: ignore[no-untyped-def]
    meet_minimum(ready)
    at(clock, TODAY, 22, 0)
    assert "alarm" not in kinds(ready)


def test_alarm_not_before_start_date(client: TestClient, clock) -> None:  # type: ignore[no-untyped-def]
    client.post("setup", json={"start_date": str(TODAY)})
    at(clock, TODAY - timedelta(days=1), 22, 30)
    assert kinds(client) == []


def test_alarm_fires_late_same_evening_but_not_after_midnight(ready: TestClient, clock) -> None:  # type: ignore[no-untyped-def]
    at(clock, TODAY, 23, 50)  # PC was asleep at 22:00
    assert "alarm" in kinds(ready)
    at(clock, TODAY + timedelta(days=1), 0, 5)
    assert "alarm" not in kinds(ready)


def test_snooze_15_minutes_max_3(ready: TestClient, clock) -> None:  # type: ignore[no-untyped-def]
    at(clock, TODAY, 22, 0)
    alarm = next(r for r in ready.get("reminders/due").json() if r["kind"] == "alarm")
    ready.post(f"reminders/{alarm['id']}/ack")
    minute = 0
    for n in range(3):
        r = ready.post(f"reminders/{alarm['id']}/snooze")
        assert r.status_code == 200
        minute += 15
        at(clock, TODAY, 22, minute - 1)
        assert "alarm" not in kinds(ready)
        at(clock, TODAY, 22, minute)
        again = next(x for x in ready.get("reminders/due").json() if x["kind"] == "alarm")
        assert again["snoozed_count"] == n + 1
        ready.post(f"reminders/{alarm['id']}/ack")
    assert again["can_snooze"] is False
    r = ready.post(f"reminders/{alarm['id']}/snooze")
    assert r.status_code == 409
    assert r.json()["error"]["code"] == "snooze_limit"


def test_daily_reminder_cannot_be_snoozed(ready: TestClient, clock) -> None:  # type: ignore[no-untyped-def]
    at(clock, TODAY, 20, 0)
    rid = ready.get("reminders/due").json()[0]["id"]
    assert ready.post(f"reminders/{rid}/snooze").status_code == 409


def test_deadline_reminders(ready: TestClient, clock) -> None:  # type: ignore[no-untyped-def]
    meet_minimum(ready)  # So daily reminders don't get in the way.
    deadline = TODAY + timedelta(days=5)
    opp = ready.post(
        "entries/today/opportunities", json=opportunity(title="Grant", deadline=str(deadline))
    ).json()

    def deadline_kinds(day, hour, minute=0):  # type: ignore[no-untyped-def]
        at(clock, day, hour, minute)
        ready.put("entries/today", json={"pomodoros": 3, "weight_kg": 80})
        if not ready.get("entries/today").json()["entry"]["opportunities"]:
            ready.post(
                "entries/today/opportunities",
                json=opportunity(deadline=str(day + timedelta(days=30))),
            )
        due = ready.get("reminders/due").json()
        for r in due:
            ready.post(f"reminders/{r['id']}/ack")
        return [(r["kind"], r["opportunity_id"]) for r in due if r["opportunity_id"] == opp["id"]]

    assert deadline_kinds(deadline - timedelta(days=3), 19, 59) == []
    assert deadline_kinds(deadline - timedelta(days=3), 20) == [("deadline_3d", opp["id"])]
    assert deadline_kinds(deadline - timedelta(days=2), 20) == []
    assert deadline_kinds(deadline - timedelta(days=1), 20) == [("deadline_1d", opp["id"])]
    assert deadline_kinds(deadline, 8, 59) == []
    assert deadline_kinds(deadline, 9) == [("deadline_day", opp["id"])]


def test_no_deadline_reminders_for_done_or_dropped(ready: TestClient, clock) -> None:  # type: ignore[no-untyped-def]
    meet_minimum(ready)
    deadline = TODAY + timedelta(days=1)
    opp = ready.post("entries/today/opportunities", json=opportunity(deadline=str(deadline))).json()
    ready.patch(f"opportunities/{opp['id']}", json={"status": "Done"})
    at(clock, TODAY, 20, 0)
    assert all(r["opportunity_id"] != opp["id"] for r in ready.get("reminders/due").json())


def test_deadline_reminder_dropped_if_status_changes_before_shown(ready: TestClient, clock) -> None:  # type: ignore[no-untyped-def]
    meet_minimum(ready)
    opp = ready.post("entries/today/opportunities", json=opportunity(deadline=str(TODAY))).json()
    at(clock, TODAY, 9, 0)
    assert any(r["opportunity_id"] == opp["id"] for r in ready.get("reminders/due").json())
    ready.patch(f"opportunities/{opp['id']}", json={"status": "Dropped"})
    assert all(r["opportunity_id"] != opp["id"] for r in ready.get("reminders/due").json())


def test_custom_reminder_time(ready: TestClient, clock) -> None:  # type: ignore[no-untyped-def]
    ready.patch("settings", json={"reminder_time": "18:15"})
    at(clock, TODAY, 18, 15)
    assert kinds(ready) == ["daily"]
