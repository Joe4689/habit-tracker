"""Runtime configuration, read once from environment variables."""

from __future__ import annotations

import os
import sys
from dataclasses import dataclass
from pathlib import Path


def default_data_dir() -> Path:
    """%APPDATA%\\Thinker on Windows; a hidden folder in the home directory elsewhere."""
    if sys.platform == "win32":
        base = os.environ.get("APPDATA") or str(Path.home() / "AppData" / "Roaming")
        return Path(base) / "Thinker"
    return Path.home() / ".thinker"


@dataclass(frozen=True)
class Config:
    data_dir: Path
    host: str
    port: int
    token: str
    watch_stdin: bool

    @property
    def db_path(self) -> Path:
        return self.data_dir / "thinker.db"

    @property
    def backup_dir(self) -> Path:
        return self.data_dir / "backups"

    @property
    def log_dir(self) -> Path:
        return self.data_dir / "logs"

    @classmethod
    def from_env(cls) -> Config:
        data_dir = Path(os.environ.get("THINKER_DATA_DIR") or default_data_dir())
        return cls(
            data_dir=data_dir,
            # Local only, by design: never bind to another interface.
            host="127.0.0.1",
            port=int(os.environ.get("THINKER_PORT", "8765")),
            token=os.environ.get("THINKER_TOKEN", ""),
            watch_stdin=os.environ.get("THINKER_WATCH_STDIN") == "1",
        )
