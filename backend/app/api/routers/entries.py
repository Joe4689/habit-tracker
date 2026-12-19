from __future__ import annotations

from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Query, status

from app.api.deps import ClockDep, SessionDep
from app.schemas.entry import DeletedEntry, EntryOut, EntryPatch, HistoryOut, TodayEntryIn, TodayOut
from app.schemas.opportunity import OpportunityIn, OpportunityOut
from app.services.entry_service import EntryService

router = APIRouter(prefix="/entries", tags=["entries"])


@router.get("/today")
def get_today(session: SessionDep, clock: ClockDep) -> TodayOut:
    return EntryService(session, clock).today()


@router.put("/today")
def put_today(data: TodayEntryIn, session: SessionDep, clock: ClockDep) -> TodayOut:
    return EntryService(session, clock).upsert_today(data)


@router.post("/today/pomodoros/increment")
def increment_pomodoros(session: SessionDep, clock: ClockDep) -> TodayOut:
    return EntryService(session, clock).increment_pomodoros()


@router.post("/today/opportunities", status_code=status.HTTP_201_CREATED)
def add_opportunity(data: OpportunityIn, session: SessionDep, clock: ClockDep) -> OpportunityOut:
    return EntryService(session, clock).add_opportunity_today(data)


@router.get("")
def history(
    session: SessionDep,
    clock: ClockDep,
    from_: Annotated[date | None, Query(alias="from")] = None,
    to: date | None = None,
    status: Literal["met", "missed"] | None = None,
) -> HistoryOut:
    return EntryService(session, clock).history(from_, to, status)


@router.get("/deleted")
def recently_deleted(session: SessionDep, clock: ClockDep) -> list[DeletedEntry]:
    return EntryService(session, clock).recently_deleted()


@router.get("/{day}")
def get_entry(day: date, session: SessionDep, clock: ClockDep) -> EntryOut:
    return EntryService(session, clock).get(day)


@router.patch("/{day}")
def patch_entry(day: date, data: EntryPatch, session: SessionDep, clock: ClockDep) -> EntryOut:
    return EntryService(session, clock).update(day, data)


@router.delete("/{day}", status_code=status.HTTP_204_NO_CONTENT)
def delete_entry(day: date, session: SessionDep, clock: ClockDep) -> None:
    EntryService(session, clock).delete(day)


@router.post("/{day}/restore")
def restore_entry(day: date, session: SessionDep, clock: ClockDep) -> EntryOut:
    return EntryService(session, clock).restore(day)
