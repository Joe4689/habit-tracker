from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, status

from app.api.deps import ClockDep, SessionDep
from app.schemas.reminder import ReminderOut
from app.services.reminder_service import ReminderService

router = APIRouter(prefix="/reminders", tags=["reminders"])


@router.get("/due")
def due(session: SessionDep, clock: ClockDep) -> list[ReminderOut]:
    return ReminderService(session, clock).due()


@router.post("/{reminder_id}/ack", status_code=status.HTTP_204_NO_CONTENT)
def ack(reminder_id: int, session: SessionDep, clock: ClockDep) -> None:
    ReminderService(session, clock).ack(reminder_id)


@router.post("/{reminder_id}/snooze")
def snooze(reminder_id: int, session: SessionDep, clock: ClockDep) -> dict[str, datetime]:
    return {"due_at": ReminderService(session, clock).snooze(reminder_id)}
