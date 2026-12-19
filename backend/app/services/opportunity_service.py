from __future__ import annotations

from datetime import date

from sqlalchemy.orm import Session

from app.core.clock import Clock
from app.core.errors import ApiError
from app.models import DailyEntry, Opportunity, OpportunityStatus
from app.repositories.opportunity_repo import OpportunityRepository
from app.schemas.messages import FIELD_MESSAGES
from app.schemas.opportunity import OpportunityIn, OpportunityOut, OpportunityPatch


def to_out(opp: Opportunity, today: date) -> OpportunityOut:
    return OpportunityOut(
        id=opp.id,
        entry_date=opp.entry.entry_date,
        title=opp.title,
        note=opp.note,
        conditions=opp.conditions,
        link=opp.link,
        deadline=opp.deadline,
        status=OpportunityStatus(opp.status),
        days_left=(opp.deadline - today).days,
    )


def deadline_error() -> ApiError:
    msg = FIELD_MESSAGES["deadline"]
    return ApiError(422, "validation_error", msg, {"deadline": msg})


class OpportunityService:
    def __init__(self, session: Session, clock: Clock) -> None:
        self.repo = OpportunityRepository(session)
        self.clock = clock

    def create(self, entry: DailyEntry, data: OpportunityIn) -> Opportunity:
        if data.deadline < self.clock.today():
            raise deadline_error()
        opp = Opportunity(
            title=data.title,
            note=data.note,
            conditions=data.conditions,
            link=data.link,
            deadline=data.deadline,
            status=data.status.value,
        )
        entry.opportunities.append(opp)
        self.repo.s.flush()
        return opp

    def list(
        self, status: OpportunityStatus | None = None, due_before: date | None = None
    ) -> list[OpportunityOut]:
        statuses = [status.value] if status else None
        today = self.clock.today()
        return [to_out(o, today) for o in self.repo.list(statuses, due_before)]

    def get(self, opp_id: int) -> OpportunityOut:
        return to_out(self._require(opp_id), self.clock.today())

    def update(self, opp_id: int, patch: OpportunityPatch) -> OpportunityOut:
        opp = self._require(opp_id)
        today = self.clock.today()
        changes = patch.model_dump(exclude_unset=True, exclude_none=True)
        new_deadline = changes.get("deadline")
        # A past deadline is only allowed when correcting an old day's entry.
        if (
            new_deadline is not None
            and new_deadline != opp.deadline
            and new_deadline < today
            and opp.entry.entry_date >= today
        ):
            raise deadline_error()
        for key, value in changes.items():
            setattr(opp, key, value.value if isinstance(value, OpportunityStatus) else value)
        self.repo.s.flush()
        return to_out(opp, today)

    def delete(self, opp_id: int) -> None:
        opp = self._require(opp_id)
        opp.deleted_at = self.clock.now()
        self.repo.s.flush()

    def _require(self, opp_id: int) -> Opportunity:
        opp = self.repo.get(opp_id)
        if opp is None:
            raise ApiError(404, "not_found", "That opportunity no longer exists.")
        return opp
