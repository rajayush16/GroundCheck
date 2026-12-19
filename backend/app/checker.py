"""Shared reference-grounding engine for the CLI and HTTP API."""
from dataclasses import dataclass, field
from typing import Literal

from .retrieval import Retriever
from .rules import compare
from .text import extract_claims, reference_passages

Mode = Literal["rules", "nli"]


@dataclass(frozen=True)
class ClaimResult:
    id: int
    claim: str
    verdict: str
    evidence_id: str | None
    evidence: str | None
    reason: str
    method: Mode
    similarity: float | None = None
    nli_scores: dict[str, float] | None = None


@dataclass(frozen=True)
class Summary:
    total_claims: int
    supported: int
    unsupported: int
    contradicted: int
    groundedness_score: float | None
    overall_verdict: str


@dataclass(frozen=True)
class EvaluationResult:
    summary: Summary
    claims: list[ClaimResult]
    missing_facts: list[str]
    verification_mode: Mode
    warnings: list[str] = field(default_factory=list)
    model_status: str = "not_requested"


def summarize(claims: list[ClaimResult]) -> Summary:
    total = len(claims)
    supported = sum(item.verdict == "SUPPORTED" for item in claims)
    contradicted = sum(item.verdict == "CONTRADICTED" for item in claims)
    if total == 0:
        overall = "NO_CLAIMS"
    elif supported == total:
        overall = "FULLY_SUPPORTED"
    elif supported:
        overall = "PARTIALLY_SUPPORTED"
    elif contradicted:
        overall = "CONTRADICTED"
    else:
        overall = "UNSUPPORTED"
    return Summary(total, supported, total - supported - contradicted, contradicted,
                   round(100 * supported / total, 1) if total else None, overall)


def resolve_claim(index: int, claim: str, candidates) -> ClaimResult:
    matches = {}
    for passage, similarity in candidates:
        decision = compare(claim, passage.text)
        if decision:
            verdict, reason = decision
            matches.setdefault(verdict, (passage, similarity, reason))
    if len(matches) == 2:
        first, second = (entry[0] for entry in matches.values())
        return ClaimResult(index, claim, "UNSUPPORTED", None, None,
                           f"The reference contains conflicting clauses ({first.id}, {second.id}).", "rules")
    if matches:
        verdict, (passage, similarity, reason) = next(iter(matches.items()))
        return ClaimResult(index, claim, verdict, passage.id, passage.text, reason, "rules", similarity)
    passage, similarity = candidates[0] if candidates else (None, None)
    return ClaimResult(index, claim, "UNSUPPORTED", passage.id if passage else None,
                       passage.text if passage else None,
                       "Retrieved text does not establish this claim." if passage else
                       "No relevant reference excerpt was found.", "rules", similarity)


def check_answer(
    reference: str, answer: str, mode: Mode = "rules", required_facts: list[str] | None = None
) -> EvaluationResult:
    if not reference.strip() or not answer.strip():
        raise ValueError("Reference and answer must both contain text.")
    if mode != "rules":
        raise ValueError("The supported verification mode is rules.")
    passages = reference_passages(reference)
    retriever = Retriever(passages)
    extracted = extract_claims(answer)
    claims = [resolve_claim(index, claim, retriever.rank(claim))
              for index, claim in enumerate(extracted, 1)]
    missing = [
        fact for fact in required_facts or []
        if not any(compare(fact, claim) and compare(fact, claim)[0] == "SUPPORTED" for claim in extracted)
    ]
    return EvaluationResult(summarize(claims), claims, missing, mode)
