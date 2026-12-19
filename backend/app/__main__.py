"""Entry point: `python -m app` (development) or thinker-backend.exe (installed)."""

from __future__ import annotations

import uvicorn

from app.core.config import Config
from app.main import create_app


def main() -> None:
    config = Config.from_env()
    uvicorn.run(
        create_app(config),
        host=config.host,
        port=config.port,
        log_level="warning",
        access_log=False,
    )


if __name__ == "__main__":
    main()
