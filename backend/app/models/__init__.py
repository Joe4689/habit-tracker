"""Importing this package registers every table on Base.metadata."""

from app.models.base import Base
from app.models.daily_entry import DailyEntry
from app.models.future import Answer, Goal, Question, Summary
from app.models.opportunity import ACTIVE_STATUSES, Opportunity, OpportunityStatus
from app.models.reminder import Reminder, ReminderKind
from app.models.setting import AppSetting

__all__ = [
    "ACTIVE_STATUSES",
    "Answer",
    "AppSetting",
    "Base",
    "DailyEntry",
    "Goal",
    "Opportunity",
    "OpportunityStatus",
    "Question",
    "Reminder",
    "ReminderKind",
    "Summary",
]
