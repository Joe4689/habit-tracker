"""Startup work: integrity check, backup, migrations, housekeeping."""

from __future__ import annotations

import logging
import threading

from sqlalchemy import inspect

from app.core.clock import Clock
from app.core.config import Config
from app.core.db import Database
from app.core.migrations import needs_upgrade, upgrade
from app.services.backup_service import BackupService, integrity_ok
from app.services.entry_service import EntryService
from app.services.reminder_service import ReminderService

log = logging.getLogger(__name__)


def prepare_database(db: Database, config: Config, clock: Clock) -> bool:
    """Returns False when the database file is damaged (the UI then offers a restore)."""
    if not integrity_ok(db.path):
        log.error("Database failed its integrity check")
        return False
    backups = BackupService(db, config.backup_dir, clock)
    has_tables = bool(inspect(db.engine).get_table_names())
    if needs_upgrade(db.engine):
        if has_tables:
            backups.create("pre-migration")
        upgrade(db.engine)
        log.info("Database migrated")
    housekeeping(db, config, clock)
    return True


def housekeeping(db: Database, config: Config, clock: Clock) -> None:
    """Runs at start and every minute: daily backup, expired deletes, due reminders."""
    BackupService(db, config.backup_dir, clock).ensure_daily()
    with db.session() as session:
        EntryService(session, clock).purge_expired()
        ReminderService(session, clock).generate()


def set_aside_damaged(db: Database, clock: Clock) -> None:
    """Keep a damaged database file for inspection and start with an empty one."""
    db.dispose()
    stamp = clock.now().strftime("%Y%m%d-%H%M%S")
    for suffix in ("", "-wal", "-shm"):
        path = db.path.with_name(db.path.name + suffix)
        if path.exists():
            path.rename(path.with_name(f"thinker-damaged-{stamp}.db{suffix}"))


def watch_parent_via_stdin(stop: threading.Event) -> None:
    """Exit when Electron goes away: its end of our stdin pipe closes."""
    import os
    import sys

    def run() -> None:
        try:
            while sys.stdin.read(1024):
                pass
        except (OSError, ValueError):
            pass
        if not stop.is_set():
            log.info("Parent process closed; shutting down")
            os._exit(0)

    threading.Thread(target=run, name="stdin-watch", daemon=True).start()
