"""Segment policy text without rewriting source excerpts."""
import re
from dataclasses import dataclass

BOUNDARY = re.compile(r"(?<=[.!?])\s+|\r?\n+|(?<=;)\s+")
ABBREVIATION = re.compile(r"(?:\b(?:mr|mrs|ms|dr|vs|etc|no|e\.g|i\.e)|\b[A-Z])\.$", re.I)
BULLET = re.compile(r"^\s*(?:[-*•]\s+|\d+[.)]\s+)")
COORDINATION = re.compile(r",\s+and\s+(?=(?:they|we|you|customers|users|refunds|orders)\s+\w+)", re.I)
CONTINUATION = re.compile(r"^(?:except\b|unless\b|only if\b|this applies only\b)", re.I)
GREETING = re.compile(r"(?:hello|hi|hey|thank you(?: for contacting us)?|thanks|i hope this helps|have a great day)[!. ]*", re.I)


@dataclass(frozen=True)
class Passage:
    id: str
    text: str


def segments(text: str) -> list[str]:
    parts = []
    for line in text.splitlines():
        start = BULLET.match(line)
        offset = start.end() if start else 0
        for boundary in BOUNDARY.finditer(line, offset):
            excerpt = line[offset:boundary.start()]
            if ABBREVIATION.search(excerpt):
                continue
            if excerpt.strip():
                parts.append(excerpt.strip())
            offset = boundary.end()
        if line[offset:].strip():
            parts.append(line[offset:].strip())
    return parts


def extract_claims(answer: str) -> list[str]:
    return [
        clause for segment in segments(answer)
        for clause in COORDINATION.split(segment)
        if clause and not GREETING.fullmatch(clause)
    ]


def reference_passages(reference: str) -> list[Passage]:
    spans: list[tuple[int, int]] = []
    cursor = 0
    for excerpt in segments(reference):
        start = reference.index(excerpt, cursor)
        end = start + len(excerpt)
        if spans and CONTINUATION.match(excerpt) and not re.search(r"\n\s*\n", reference[cursor:start]):
            spans[-1] = (spans[-1][0], end)
        else:
            spans.append((start, end))
        cursor = end
    return [Passage(f"R{index}", reference[start:end])
            for index, (start, end) in enumerate(spans, 1)]
