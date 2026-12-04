"""Public evaluation intake. The receipt grants no account or service access."""

from typing import Literal

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, EmailStr, Field, ValidationError
from starlette.concurrency import run_in_threadpool

from .store import transaction
from shared.auth.device_policy import enforce_desktop_access

router = APIRouter()


class EvaluationRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid", strict=True)

    full_name: str = Field(min_length=1, max_length=120)
    email: EmailStr = Field(max_length=254)
    phone: str = Field(pattern=r"^\+[1-9][0-9]{6,14}$")
    company_or_description: str = Field(min_length=1, max_length=160)
    email_consent: Literal[True]
    contact_consent: bool = False


@router.post("/forms/evaluation", status_code=204)
async def evaluation(request: Request) -> Response:
    enforce_desktop_access(request)
    # Keep the limit effective for requests without a Content-Length header.
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > 8192:
            raise HTTPException(413, "Evaluation form exceeds size limit.")
        body.extend(chunk)
    try:
        details = EvaluationRequest.model_validate_json(body)
    except ValidationError:
        raise HTTPException(422, "Check the required evaluation form fields.") from None

    await run_in_threadpool(record, request.state.audit_id, details)
    return Response(status_code=204)


def record(request_id, details: EvaluationRequest):
    with transaction(request_id) as db:
        db.execute(
            "select intake.record_evaluation(%s,%s,%s,%s,%s,%s)",
            (
                details.full_name,
                details.email,
                details.phone,
                details.company_or_description,
                details.email_consent,
                details.contact_consent,
            ),
        )
