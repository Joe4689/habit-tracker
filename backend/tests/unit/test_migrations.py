from pathlib import Path

from sqlalchemy import inspect

from app.core.db import Database
from app.core.migrations import current_revision, head_revision, needs_upgrade, upgrade


def test_upgrade_from_empty_database(tmp_path: Path) -> None:
    db = Database(tmp_path / "t.db")
    assert needs_upgrade(db.engine)
    upgrade(db.engine)
    assert current_revision(db.engine) == head_revision(db.engine)
    tables = set(inspect(db.engine).get_table_names())
    assert {
        "daily_entry",
        "opportunity",
        "reminder",
        "app_setting",
        "question",
        "answer",
        "goal",
        "summary",
    } <= tables
    assert not needs_upgrade(db.engine)
    upgrade(db.engine)  # Running twice is harmless.
    db.dispose()
