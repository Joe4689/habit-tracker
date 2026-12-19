"""Reusable validated field types."""

from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from typing import Annotated

from pydantic import AfterValidator, BeforeValidator, Field, HttpUrl, TypeAdapter

from app.schemas.messages import FIELD_MESSAGES

WEIGHT_MIN = Decimal("20.00")
WEIGHT_MAX = Decimal("400.00")


def _whole_number(value: object) -> object:
    # Reject booleans and fractional numbers like 2.5, accept "3" and 3.0.
    if isinstance(value, bool):
        raise ValueError(FIELD_MESSAGES["pomodoros"])
    if isinstance(value, float) and not value.is_integer():
        raise ValueError(FIELD_MESSAGES["pomodoros"])
    return value


def _weight(value: Decimal) -> Decimal:
    try:
        rounded = value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    except InvalidOperation as exc:
        raise ValueError(FIELD_MESSAGES["weight_kg"]) from exc
    if not (WEIGHT_MIN <= rounded <= WEIGHT_MAX):
        raise ValueError(FIELD_MESSAGES["weight_kg"])
    return rounded


_url_adapter = TypeAdapter(HttpUrl)


def _link(value: str) -> str:
    value = value.strip()
    if len(value) > 2048 or not value.lower().startswith(("http://", "https://")):
        raise ValueError(FIELD_MESSAGES["link"])
    try:
        _url_adapter.validate_python(value)
    except ValueError as exc:
        raise ValueError(FIELD_MESSAGES["link"]) from exc
    return value


def _trimmed(min_len: int, max_len: int, field: str) -> AfterValidator:
    def check(value: str) -> str:
        value = value.strip()
        if not (min_len <= len(value) <= max_len):
            raise ValueError(FIELD_MESSAGES[field])
        return value

    return AfterValidator(check)


Pomodoros = Annotated[int, BeforeValidator(_whole_number), Field(ge=0)]
WeightKg = Annotated[Decimal, AfterValidator(_weight)]
Title = Annotated[str, _trimmed(3, 120, "title")]
Note = Annotated[str, _trimmed(1, 10_000, "note")]
Conditions = Annotated[str, _trimmed(1, 5_000, "conditions")]
Link = Annotated[str, AfterValidator(_link)]
