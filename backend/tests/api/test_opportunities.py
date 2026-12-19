from datetime import timedelta

import pytest
from fastapi.testclient import TestClient

from tests.conftest import TODAY, at, opportunity


@pytest.mark.parametrize(
    ("field", "value", "message"),
    [
        ("title", "ab", "Give the opportunity a short title."),
        ("title", "   ", "Give the opportunity a short title."),
        ("title", "x" * 121, "Give the opportunity a short title."),
        ("note", "", "Describe the opportunity."),
        ("note", "x" * 10_001, "Describe the opportunity."),
        ("conditions", " ", "List the conditions or requirements."),
        ("link", "example.com", "Enter a full link starting with https://."),
        ("link", "ftp://example.com", "Enter a full link starting with https://."),
        ("link", "https://" + "a" * 2050 + ".com", "Enter a full link starting with https://."),
        ("deadline", str(TODAY - timedelta(days=1)), "Pick a deadline from today onward."),
    ],
)
def test_opportunity_validation(ready: TestClient, field: str, value: str, message: str) -> None:
    r = ready.post("entries/today/opportunities", json=opportunity(**{field: value}))
    assert r.status_code == 422
    assert r.json()["error"]["fields"][field] == message


def test_required_fields(ready: TestClient) -> None:
    for field in ("title", "note", "conditions", "link", "deadline"):
        data = opportunity()
        del data[field]
        assert ready.post("entries/today/opportunities", json=data).status_code == 422


def test_title_trimmed_and_deadline_today_allowed(ready: TestClient) -> None:
    r = ready.post(
        "entries/today/opportunities", json=opportunity(title="  Spaced  ", deadline=str(TODAY))
    )
    assert r.status_code == 201
    assert r.json()["title"] == "Spaced"


def test_list_sorted_by_deadline_and_filter(ready: TestClient) -> None:
    ready.post(
        "entries/today/opportunities",
        json=opportunity(title="Later", deadline=str(TODAY + timedelta(days=9))),
    )
    ready.post(
        "entries/today/opportunities",
        json=opportunity(title="Sooner", deadline=str(TODAY + timedelta(days=2))),
    )
    titles = [o["title"] for o in ready.get("opportunities").json()]
    assert titles == ["Sooner", "Later"]
    soon = ready.get("opportunities", params={"due_before": str(TODAY + timedelta(days=3))}).json()
    assert [o["title"] for o in soon] == ["Sooner"]


def test_status_change_and_filter(ready: TestClient) -> None:
    opp = ready.post("entries/today/opportunities", json=opportunity()).json()
    r = ready.patch(f"opportunities/{opp['id']}", json={"status": "Applied"})
    assert r.json()["status"] == "Applied"
    assert len(ready.get("opportunities", params={"status": "Applied"}).json()) == 1
    assert ready.get("opportunities", params={"status": "Open"}).json() == []
    assert ready.patch(f"opportunities/{opp['id']}", json={"status": "Lost"}).status_code == 422


def test_past_deadline_only_allowed_for_old_entries(ready: TestClient, clock) -> None:  # type: ignore[no-untyped-def]
    opp = ready.post("entries/today/opportunities", json=opportunity()).json()
    past = str(TODAY - timedelta(days=1))
    assert ready.patch(f"opportunities/{opp['id']}", json={"deadline": past}).status_code == 422
    at(clock, TODAY + timedelta(days=5))
    r = ready.patch(f"opportunities/{opp['id']}", json={"deadline": past})
    assert r.status_code == 200


def test_delete_opportunity(ready: TestClient) -> None:
    opp = ready.post("entries/today/opportunities", json=opportunity()).json()
    assert ready.delete(f"opportunities/{opp['id']}").status_code == 204
    assert ready.get(f"opportunities/{opp['id']}").status_code == 404
    assert ready.get("entries/today").json()["entry"]["opportunities"] == []
