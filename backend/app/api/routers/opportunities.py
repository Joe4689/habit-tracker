from __future__ import annotations

from datetime import date

from fastapi import APIRouter, status

from app.api.deps import ClockDep, SessionDep
from app.models import OpportunityStatus
from app.schemas.opportunity import OpportunityOut, OpportunityPatch
from app.services.opportunity_service import OpportunityService

router = APIRouter(prefix="/opportunities", tags=["opportunities"])


@router.get("")
def list_opportunities(
    session: SessionDep,
    clock: ClockDep,
    status: OpportunityStatus | None = None,
    due_before: date | None = None,
) -> list[OpportunityOut]:
    return OpportunityService(session, clock).list(status, due_before)


@router.get("/{opp_id}")
def get_opportunity(opp_id: int, session: SessionDep, clock: ClockDep) -> OpportunityOut:
    return OpportunityService(session, clock).get(opp_id)


@router.patch("/{opp_id}")
def patch_opportunity(
    opp_id: int, data: OpportunityPatch, session: SessionDep, clock: ClockDep
) -> OpportunityOut:
    return OpportunityService(session, clock).update(opp_id, data)


@router.delete("/{opp_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_opportunity(opp_id: int, session: SessionDep, clock: ClockDep) -> None:
    OpportunityService(session, clock).delete(opp_id)
