"""Health, backups and recovery."""

from __future__ import annotations

from fastapi import APIRouter, Request, status

from app import __version__
from app.api.deps import ClockDep
from app.bootstrap import prepare_database
from app.core.migrations import current_revision
from app.schemas.reminder import BackupOut, HealthOut
from app.services.backup_service import BackupService

router = APIRouter(tags=["system"])


def _backups(request: Request, clock: ClockDep) -> BackupService:
    return BackupService(request.app.state.db, request.app.state.config.backup_dir, clock)


def _reopen(request: Request, clock: ClockDep) -> None:
    """After a restore: check the file again and migrate it if the backup is older."""
    state = request.app.state
    state.integrity_ok = prepare_database(state.db, state.config, clock)


@router.get("/health")
def health(request: Request) -> HealthOut:
    db = request.app.state.db
    ok = request.app.state.integrity_ok
    return HealthOut(
        status="ok",
        db_revision=current_revision(db.engine) if ok else None,
        integrity_ok=ok,
        version=__version__,
    )


@router.get("/backups")
def list_backups(request: Request, clock: ClockDep) -> list[BackupOut]:
    return _backups(request, clock).list()


@router.post("/backups", status_code=status.HTTP_201_CREATED)
def create_backup(request: Request, clock: ClockDep) -> BackupOut:
    return _backups(request, clock).create("manual")


@router.post("/backups/{name}/restore")
def restore_backup(name: str, request: Request, clock: ClockDep) -> HealthOut:
    _backups(request, clock).restore(name)
    _reopen(request, clock)
    return health(request)


@router.post("/backups/restore-latest")
def restore_latest(request: Request, clock: ClockDep) -> HealthOut:
    """Used by the recovery screen when the database failed its integrity check."""
    service = _backups(request, clock)
    name = service.latest_good()
    if name is not None:
        service.restore(name)
        _reopen(request, clock)
    return health(request)
