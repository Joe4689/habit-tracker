"""Online SQLite backups: once a day, before migrations and restores; newest 14 kept."""

from __future__ import annotations

import logging
import os
import re
import sqlite3
from datetime import datetime
from pathlib import Path

from app.core.clock import Clock
from app.core.db import Database
from app.core.errors import ApiError
from app.schemas.reminder import BackupOut

log = logging.getLogger(__name__)

KEEP = 14
_NAME = re.compile(r"^thinker-(\d{8}-\d{6})(?:-[a-z-]+)?\.db$")


def integrity_ok(db_path: Path) -> bool:
    if not db_path.exists():
        return True
    try:
        with sqlite3.connect(db_path) as conn:
            row = conn.execute("PRAGMA integrity_check").fetchone()
        return bool(row and row[0] == "ok")
    except sqlite3.DatabaseError:
        return False


def _copy(source: Path, target: Path) -> None:
    src = sqlite3.connect(source)
    dst = sqlite3.connect(target)
    try:
        with dst:
            src.backup(dst)
    finally:
        src.close()
        dst.close()


class BackupService:
    def __init__(self, db: Database, backup_dir: Path, clock: Clock) -> None:
        self.db = db
        self.dir = backup_dir
        self.clock = clock

    def create(self, reason: str = "") -> BackupOut:
        self.dir.mkdir(parents=True, exist_ok=True)
        stamp = self.clock.now().strftime("%Y%m%d-%H%M%S")
        suffix = f"-{reason}" if reason else ""
        target = self.dir / f"thinker-{stamp}{suffix}.db"
        n = 1
        while target.exists():  # Two backups in the same second.
            target = self.dir / f"thinker-{stamp}{suffix}-{'x' * n}.db"
            n += 1
        _copy(self.db.path, target)
        log.info("Backup created (%s)", reason or "manual")
        self.prune()
        return self._describe(target)

    def list(self) -> list[BackupOut]:
        if not self.dir.exists():
            return []
        files = [p for p in self.dir.iterdir() if _NAME.match(p.name)]
        files.sort(key=lambda p: p.name, reverse=True)
        return [self._describe(p) for p in files]

    def prune(self) -> None:
        for backup in self.list()[KEEP:]:
            (self.dir / backup.name).unlink(missing_ok=True)

    def ensure_daily(self) -> bool:
        """Make today's automatic backup if there is none yet."""
        if not self.db.path.exists():
            return False
        prefix = f"thinker-{self.clock.today():%Y%m%d}-"
        if any(b.name.startswith(prefix) for b in self.list()):
            return False
        self.create("daily")
        return True

    def restore(self, name: str) -> None:
        match = _NAME.match(name)
        source = self.dir / name
        if not match or not source.is_file():
            raise ApiError(404, "not_found", "That backup could not be found.")
        if not integrity_ok(source):
            raise ApiError(422, "corrupt_backup", "That backup is damaged. Pick another one.")
        if integrity_ok(self.db.path):
            self.create("pre-restore")  # So a restore can itself be undone.
        staged = self.db.path.with_name("thinker-restoring.db")
        staged.unlink(missing_ok=True)
        _copy(source, staged)
        # Swap files only after the copy is complete, so a failure leaves the old DB in place.
        self.db.dispose()
        for suffix in ("-wal", "-shm"):
            self.db.path.with_name(self.db.path.name + suffix).unlink(missing_ok=True)
        os.replace(staged, self.db.path)
        log.info("Database restored from a backup")

    def latest_good(self) -> str | None:
        for backup in self.list():
            if integrity_ok(self.dir / backup.name):
                return backup.name
        return None

    def _describe(self, path: Path) -> BackupOut:
        match = _NAME.match(path.name)
        created = (
            datetime.strptime(match.group(1), "%Y%m%d-%H%M%S")
            if match
            else datetime.fromtimestamp(path.stat().st_mtime)
        )
        return BackupOut(name=path.name, created_at=created, size_bytes=path.stat().st_size)
