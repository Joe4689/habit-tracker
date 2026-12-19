"""FastAPI app factory. Lifespan: integrity check, backup, migrate, then scheduler."""

from __future__ import annotations

import logging
import os
import threading
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app import __version__
from app.api.routers import entries, opportunities, reminders, settings, stats, system
from app.bootstrap import prepare_database, set_aside_damaged, watch_parent_via_stdin
from app.core.clock import Clock
from app.core.config import Config
from app.core.db import Database
from app.core.errors import ApiError, install_error_handlers
from app.core.logging import setup_logging
from app.core.security import check_token
from app.scheduler.jobs import start_scheduler
from app.schemas.messages import FIELD_MESSAGES

log = logging.getLogger(__name__)

API_PREFIX = "/api/v1"


def create_app(
    config: Config | None = None,
    clock: Clock | None = None,
    *,
    run_scheduler: bool = True,
    log_to_file: bool = True,
) -> FastAPI:
    config = config or Config.from_env()
    clock = clock or Clock()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        if log_to_file:
            setup_logging(config.log_dir)
        stop = threading.Event()
        if config.watch_stdin:
            watch_parent_via_stdin(stop)
        app.state.integrity_ok = prepare_database(app.state.db, config, clock)
        scheduler = (
            start_scheduler(app.state.db, config, clock, lambda: bool(app.state.integrity_ok))
            if run_scheduler
            else None
        )
        log.info("Backend %s started", __version__)
        yield
        stop.set()
        if scheduler is not None:
            scheduler.shutdown(wait=False)
        app.state.db.dispose()

    app = FastAPI(title="Thinker API", version=__version__, lifespan=lifespan)
    app.state.config = config
    app.state.clock = clock
    app.state.db = Database(config.db_path)
    app.state.integrity_ok = True
    install_error_handlers(app, FIELD_MESSAGES)

    # Only for running the UI in a normal browser during development and UI tests.
    if os.environ.get("THINKER_DEV_CORS") == "1":
        app.add_middleware(
            CORSMiddleware,
            allow_origin_regex=r"^http://(localhost|127\.0\.0\.1):\d+$",
            allow_methods=["*"],
            allow_headers=["*"],
        )

    @app.middleware("http")
    async def block_when_damaged(request: Request, call_next):  # type: ignore[no-untyped-def]
        # While the DB is damaged, only health and backup routes may run.
        path = request.url.path
        if not request.app.state.integrity_ok and not (
            path.endswith("/health") or "/backups" in path
        ):
            from fastapi.responses import JSONResponse

            from app.core.errors import error_body

            return JSONResponse(
                error_body("database_damaged", "Your data file is damaged. Restore a backup."),
                status_code=503,
            )
        return await call_next(request)

    auth = [Depends(check_token)]
    for module in (entries, opportunities, stats, settings, reminders, system):
        app.include_router(module.router, prefix=API_PREFIX, dependencies=auth)

    @app.post(f"{API_PREFIX}/backups/start-fresh", dependencies=auth, tags=["system"])
    def start_fresh(request: Request) -> dict[str, bool]:
        if request.app.state.integrity_ok:
            raise ApiError(409, "not_damaged", "Your data file is fine; nothing was changed.")
        set_aside_damaged(request.app.state.db, clock)
        request.app.state.integrity_ok = prepare_database(request.app.state.db, config, clock)
        return {"integrity_ok": request.app.state.integrity_ok}

    return app
