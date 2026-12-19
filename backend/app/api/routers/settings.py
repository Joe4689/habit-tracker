from __future__ import annotations

from fastapi import APIRouter

from app.api.deps import ClockDep, SessionDep
from app.schemas.settings import SettingsOut, SettingsPatch, SetupIn, SetupStatus
from app.services.settings_service import SettingsService

router = APIRouter(tags=["settings"])


@router.get("/setup")
def get_setup(session: SessionDep, clock: ClockDep) -> SetupStatus:
    return SetupStatus(done=SettingsService(session, clock).is_setup_done(), today=clock.today())


@router.post("/setup")
def post_setup(data: SetupIn, session: SessionDep, clock: ClockDep) -> SettingsOut:
    return SettingsService(session, clock).setup(data)


@router.get("/settings")
def get_settings(session: SessionDep, clock: ClockDep) -> SettingsOut:
    return SettingsService(session, clock).get()


@router.patch("/settings")
def patch_settings(data: SettingsPatch, session: SessionDep, clock: ClockDep) -> SettingsOut:
    return SettingsService(session, clock).update(data)
