"""Shared reference-grounding engine for the CLI and HTTP API."""
from dataclasses import dataclass, field, replace
from typing import Literal

from . import nli
from .retrieval import Retriever
from .rules import BOUND, NUMBER, QUALIFIER, compare, normalize
from .text import Passage, extract_claims, reference_passages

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


def resolve_claim(index: int, claim: str, candidates: list[tuple[Passage, float]]) -> ClaimResult:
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
    if mode not in ("rules", "nli"):
        raise ValueError("Verification mode must be rules or nli.")
    passages = reference_passages(reference)
    retriever = Retriever(passages)
    extracted = extract_claims(answer)
    ranked = [retriever.rank(claim) for claim in extracted]
    claims = [resolve_claim(index, claim, candidates)
              for index, (claim, candidates) in enumerate(zip(extracted, ranked), 1)]
    warnings = []
    status = "not_requested"
    actual_mode: Mode = "rules"
    if mode == "nli":
        try:
            if (status := nli.model_status()) in {"loaded", "cached"}:
                claims, scored = apply_nli(claims, ranked)
                actual_mode = "nli" if scored else "rules"
                status = "loaded" if scored else status
                if not scored:
                    warnings.append("No retrieved pair required or qualified for NLI. Rules were used.")
            else:
                warnings.append("Local NLI is unavailable. Run npm run setup:ml to install and cache it. Rules were used.")
        except Exception:
            status = "unavailable"
            warnings.append("Local NLI could not run. Rules were used.")
    missing = [
        fact for fact in required_facts or []
        if not any(normalize(fact) == normalize(claim) for claim in extracted)
    ]
    return EvaluationResult(summarize(claims), claims, missing, actual_mode, warnings, status)


def apply_nli(
    claims: list[ClaimResult], ranked: list[list[tuple[Passage, float]]]
) -> tuple[list[ClaimResult], bool]:
    jobs = []
    for item, candidates in zip(claims, ranked, strict=True):
        if item.verdict != "UNSUPPORTED" or "conflicting clauses" in item.reason:
            continue
        hypothesis = normalize(item.claim)
        for passage, similarity in candidates:
            premise = normalize(passage.text)
            if NUMBER.findall(premise) != NUMBER.findall(hypothesis):
                continue
            if any(pattern.search(premise) or pattern.search(hypothesis) for pattern in (QUALIFIER, BOUND)):
                continue
            jobs.append((item, passage, similarity))
    if not jobs:
        return claims, False
    scores = nli.predict([(passage.text, item.claim) for item, passage, _ in jobs])
    decisions: dict[int, dict[str, ClaimResult]] = {}
    attempted: dict[int, ClaimResult] = {}
    for (item, passage, similarity), row in zip(jobs, scores, strict=True):
        if row is None:
            continue
        attempted.setdefault(item.id, replace(item, method="nli", nli_scores=row,
                                             evidence_id=passage.id, evidence=passage.text,
                                             similarity=similarity))
        label = max(row, key=row.__getitem__)
        if label == "neutral" or row[label] < nli.MIN_SCORE:
            continue
        verdict = "SUPPORTED" if label == "entailment" else "CONTRADICTED"
        decisions.setdefault(item.id, {}).setdefault(verdict, ClaimResult(
            item.id, item.claim, verdict, passage.id, passage.text,
            f"The local model classified the reference and claim as {label}.",
            "nli", similarity, row,
        ))
    resolved = []
    for item in claims:
        choices = decisions.get(item.id, {})
        if len(choices) == 1:
            resolved.append(next(iter(choices.values())))
        elif choices:
            resolved.append(replace(
                item, reason="The model found both support and contradiction in the retrieved clauses.",
                method="nli", evidence_id=None, evidence=None, similarity=None,
            ))
        else:
            resolved.append(attempted.get(item.id, item))
    return resolved, bool(attempted)
