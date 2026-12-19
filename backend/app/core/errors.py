"""One error shape for every failure: {"error": {"code", "message", "fields"}}."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

log = logging.getLogger(__name__)


class ApiError(Exception):
    def __init__(
        self, status: int, code: str, message: str, fields: dict[str, str] | None = None
    ) -> None:
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message
        self.fields = fields or {}


def error_body(code: str, message: str, fields: dict[str, str] | None = None) -> dict[str, Any]:
    return {"error": {"code": code, "message": message, "fields": fields or {}}}


def _field_name(loc: tuple[Any, ...]) -> str:
    parts = [str(p) for p in loc if p not in ("body", "query", "path")]
    return ".".join(parts) or "request"


def _friendly(err: dict[str, Any], field_messages: dict[str, str]) -> str:
    loc = [str(p) for p in err.get("loc", ())]
    # Prefer the per-field message, e.g. for "opportunity.link" use the one for "link".
    for part in reversed(loc):
        if part in field_messages:
            return field_messages[part]
    ctx = err.get("ctx") or {}
    original = ctx.get("error")
    # Our own validators raise ValueError with a message meant for people.
    if isinstance(original, ValueError) and str(original):
        return str(original)
    msg = str(err.get("msg", "Invalid value."))
    return msg.removeprefix("Value error, ")


def install_error_handlers(app: FastAPI, field_messages: dict[str, str]) -> None:
    @app.exception_handler(ApiError)
    async def _api_error(_req: Request, exc: ApiError) -> JSONResponse:
        return JSONResponse(error_body(exc.code, exc.message, exc.fields), status_code=exc.status)

    @app.exception_handler(RequestValidationError)
    async def _validation(_req: Request, exc: RequestValidationError) -> JSONResponse:
        fields: dict[str, str] = {}
        for err in exc.errors():
            fields.setdefault(
                _field_name(tuple(err.get("loc", ()))), _friendly(err, field_messages)
            )
        first = next(iter(fields.values()), "Some fields are not valid.")
        return JSONResponse(error_body("validation_error", first, fields), status_code=422)

    @app.exception_handler(StarletteHTTPException)
    async def _http(_req: Request, exc: StarletteHTTPException) -> JSONResponse:
        code = "not_found" if exc.status_code == 404 else "http_error"
        return JSONResponse(error_body(code, str(exc.detail)), status_code=exc.status_code)

    @app.exception_handler(Exception)
    async def _unexpected(_req: Request, exc: Exception) -> JSONResponse:
        log.exception("Unexpected error: %s", type(exc).__name__)
        return JSONResponse(
            error_body(
                "internal_error",
                "Something went wrong on our side. Your data is safe; please try again.",
            ),
            status_code=500,
        )
