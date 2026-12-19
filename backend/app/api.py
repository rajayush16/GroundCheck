"""Stateless local HTTP interface for GroundCheck."""
import logging
import os
from typing import Annotated

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

from . import nli
from .checker import EvaluationResult, Mode, check_answer
from .examples import load_examples

MAX_REFERENCE = 24_000
MAX_ANSWER = 8_000
MAX_FACTS = 20
MAX_FACT_LENGTH = 500
Fact = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=MAX_FACT_LENGTH)]
logger = logging.getLogger(__name__)

app = FastAPI(title="GroundCheck", version="1.0")
origins = os.getenv("GROUNDCHECK_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
app.add_middleware(CORSMiddleware, allow_origins=[origin.strip() for origin in origins.split(",")],
                   allow_methods=["GET", "POST"], allow_headers=["Content-Type"])


class CheckRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    reference: str = Field(min_length=1, max_length=MAX_REFERENCE)
    answer: str = Field(min_length=1, max_length=MAX_ANSWER)
    mode: Mode = "rules"
    required_facts: list[Fact] = Field(default_factory=list, max_length=MAX_FACTS)

    @field_validator("reference", "answer")
    @classmethod
    def require_text(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Must contain text.")
        return value


class Example(BaseModel):
    id: str
    title: str
    reference: str
    answer: str
    required_facts: list[str]


class Health(BaseModel):
    status: str
    model_status: str


@app.exception_handler(RequestValidationError)
async def invalid_request(_request: Request, error: RequestValidationError) -> JSONResponse:
    details = [{"field": ".".join(map(str, item["loc"][1:])), "message": item["msg"]}
               for item in error.errors() if item["type"] != "extra_forbidden"]
    return JSONResponse(status_code=422, content={
        "detail": details or [{"field": "request", "message": "Unexpected request fields."}]
    })


@app.post("/api/v1/check", response_model=EvaluationResult)
def evaluate(payload: CheckRequest) -> EvaluationResult | JSONResponse:
    try:
        return check_answer(payload.reference, payload.answer, payload.mode, payload.required_facts)
    except Exception as exc:
        logger.error("Evaluation failed (%s)", type(exc).__name__)
        return JSONResponse(status_code=500, content={"detail": "Evaluation failed."})


@app.get("/api/v1/examples", response_model=list[Example])
def examples() -> list[dict]:
    return load_examples()


@app.get("/api/v1/health", response_model=Health)
def health() -> Health:
    try:
        status = nli.model_status()
    except Exception:
        status = "unavailable"
    return Health(status="ok", model_status=status)
