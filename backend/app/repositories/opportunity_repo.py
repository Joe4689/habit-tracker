from __future__ import annotations

from collections.abc import Sequence
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models import DailyEntry, Opportunity


class OpportunityRepository:
    def __init__(self, session: Session) -> None:
        self.s = session

    def get(self, opp_id: int) -> Opportunity | None:
        stmt = (
            select(Opportunity)
            .join(Opportunity.entry)
            .where(
                Opportunity.id == opp_id,
                Opportunity.deleted_at.is_(None),
                DailyEntry.deleted_at.is_(None),
            )
            .options(joinedload(Opportunity.entry))
        )
        return self.s.scalars(stmt).first()

    def list(
        self,
        statuses: Sequence[str] | None = None,
        due_before: date | None = None,
        due_from: date | None = None,
    ) -> list[Opportunity]:
        stmt = (
            select(Opportunity)
            .join(Opportunity.entry)
            .where(Opportunity.deleted_at.is_(None), DailyEntry.deleted_at.is_(None))
            .options(joinedload(Opportunity.entry))
            .order_by(Opportunity.deadline, Opportunity.id)
        )
        if statuses:
            stmt = stmt.where(Opportunity.status.in_(list(statuses)))
        if due_before is not None:
            stmt = stmt.where(Opportunity.deadline <= due_before)
        if due_from is not None:
            stmt = stmt.where(Opportunity.deadline >= due_from)
        return list(self.s.scalars(stmt))

    def add(self, opp: Opportunity) -> Opportunity:
        self.s.add(opp)
        self.s.flush()
        return opp
