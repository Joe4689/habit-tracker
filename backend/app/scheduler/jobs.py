"""APScheduler runs housekeeping every 60 seconds in a background thread."""

from __future__ import annotations

import logging
from collections.abc import Callable

from apscheduler.schedulers.background import BackgroundScheduler

from app.bootstrap import housekeeping
from app.core.clock import Clock
from app.core.config import Config
from app.core.db import Database

log = logging.getLogger(__name__)


def start_scheduler(
    db: Database, config: Config, clock: Clock, is_healthy: Callable[[], bool]
) -> BackgroundScheduler:
    def tick() -> None:
        if not is_healthy():
            return
        try:
            housekeeping(db, config, clock)
        except Exception:  # Never let one failed tick stop future ones.
            log.exception("Scheduled housekeeping failed")

    scheduler = BackgroundScheduler(daemon=True)
    scheduler.add_job(tick, "interval", seconds=60, id="housekeeping", coalesce=True)
    scheduler.start()
    return scheduler
