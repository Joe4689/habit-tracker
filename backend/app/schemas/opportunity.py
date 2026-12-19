from __future__ import annotations

from datetime import date

from pydantic import BaseModel, ConfigDict

from app.models.opportunity import OpportunityStatus
from app.schemas.common import Conditions, Link, Note, Title


class OpportunityIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Title
    note: Note
    conditions: Conditions
    link: Link
    deadline: date
    status: OpportunityStatus = OpportunityStatus.OPEN


class OpportunityPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Title | None = None
    note: Note | None = None
    conditions: Conditions | None = None
    link: Link | None = None
    deadline: date | None = None
    status: OpportunityStatus | None = None


class OpportunityOut(BaseModel):
    id: int
    entry_date: date
    title: str
    note: str
    conditions: str
    link: str
    deadline: date
    status: OpportunityStatus
    days_left: int
