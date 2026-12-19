"""Every request must carry the per-launch token that Electron generated."""

from __future__ import annotations

import secrets

from fastapi import Request

from app.core.errors import ApiError


def check_token(request: Request) -> None:
    expected: str = request.app.state.config.token
    if not expected:
        return  # Token disabled (tests and local development only).
    given = request.headers.get("x-thinker-token", "")
    if not secrets.compare_digest(given, expected):
        raise ApiError(401, "unauthorized", "This request is not allowed.")
