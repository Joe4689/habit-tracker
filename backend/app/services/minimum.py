"""Pure rules for the daily minimum, shared by check-ins, history, stats and reminders."""

from __future__ import annotations

from app.models import DailyEntry, Opportunity
from app.schemas.entry import MinimumStatus, MissingItem
from app.schemas.settings import Minimums


def live_opportunities(entry: DailyEntry | None) -> list[Opportunity]:
    if entry is None:
        return []
    return [o for o in entry.opportunities if o.deleted_at is None]


def evaluate(entry: DailyEntry | None, minimums: Minimums) -> MinimumStatus:
    pomodoros = entry.pomodoros if entry else 0
    opportunities = len(live_opportunities(entry))
    has_weight = entry is not None and entry.weight_kg is not None

    missing: list[MissingItem] = []
    if pomodoros < minimums.pomodoros:
        missing.append("pomodoros")
    if opportunities < minimums.opportunities:
        missing.append("opportunity")
    if minimums.weight and not has_weight:
        missing.append("weight")

    total = 3
    return MinimumStatus(
        met=not missing,
        done=total - len(missing),
        total=total,
        missing=missing,
        pomodoros_required=minimums.pomodoros,
    )


def describe_missing(entry: DailyEntry | None, minimums: Minimums) -> list[str]:
    """Plain-language list of what is still missing today, e.g. '2 more pomodoros'."""
    status = evaluate(entry, minimums)
    out: list[str] = []
    for item in status.missing:
        if item == "pomodoros":
            left = minimums.pomodoros - (entry.pomodoros if entry else 0)
            out.append(f"{left} more pomodoro{'s' if left != 1 else ''}")
        elif item == "opportunity":
            out.append("today's opportunity")
        else:
            out.append("your weight")
    return out
