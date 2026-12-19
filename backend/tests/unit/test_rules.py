from datetime import date, timedelta
from decimal import Decimal

from app.models import DailyEntry, Opportunity
from app.schemas.settings import Minimums
from app.services.minimum import describe_missing, evaluate
from app.services.stats_service import streaks

D = date(2026, 12, 18)


def day(n: int) -> date:
    return D - timedelta(days=n)


def entry(pomodoros: int = 0, weight: str | None = None, opps: int = 0) -> DailyEntry:
    e = DailyEntry(entry_date=D, pomodoros=pomodoros, weight_kg=Decimal(weight) if weight else None)
    e.opportunities = [Opportunity(title=f"opp {i}", deleted_at=None) for i in range(opps)]
    return e


def test_minimum_needs_all_three() -> None:
    m = Minimums()
    assert evaluate(None, m).missing == ["pomodoros", "opportunity", "weight"]
    assert evaluate(entry(3, "80", 1), m).met is True
    assert evaluate(entry(2, "80", 1), m).missing == ["pomodoros"]
    assert evaluate(entry(3, None, 1), m).missing == ["weight"]
    assert evaluate(entry(3, "80", 0), m).missing == ["opportunity"]


def test_minimums_come_from_settings() -> None:
    m = Minimums(pomodoros=1, opportunities=0, weight=False)
    assert evaluate(entry(1), m).met is True


def test_describe_missing() -> None:
    assert describe_missing(entry(2), Minimums()) == [
        "1 more pomodoro",
        "today's opportunity",
        "your weight",
    ]


def test_streaks() -> None:
    days = [day(n) for n in range(6, -1, -1)]
    assert streaks(days, set(), D) == (0, 0)
    assert streaks(days, {day(1), day(2)}, D) == (2, 2)
    assert streaks(days, {day(0), day(1)}, D) == (2, 2)
    assert streaks(days, {day(6), day(5), day(4), day(1)}, D) == (1, 3)
    assert streaks(days, {day(6), day(5), day(4), day(2)}, D) == (0, 3)
