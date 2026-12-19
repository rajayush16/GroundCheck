import json
import subprocess
import sys

import pytest

from backend.app.checker import check_answer
from backend.app.examples import load_examples


@pytest.mark.parametrize("example", [item for item in load_examples() if item["id"] != "paraphrase"],
                         ids=lambda item: item["id"])
def test_examples(example):
    result = check_answer(example["reference"], example["answer"], required_facts=example["required_facts"])
    assert [claim.verdict for claim in result.claims] == example["expected"]
    assert result.missing_facts == example["required_facts"]
    for claim in result.claims:
        if claim.evidence:
            assert claim.evidence in example["reference"]


@pytest.mark.parametrize("reference,answer", [("", "A"), ("A", ""), (" ", "A"), ("A", "  ")])
def test_blank_inputs(reference, answer):
    with pytest.raises(ValueError):
        check_answer(reference, answer)


def test_no_claims_and_duplicate_claims():
    assert check_answer("Warranty lasts 6 months.", "Hello!").summary.groundedness_score is None
    result = check_answer("Delivery costs $1.", "Delivery costs $1. Delivery costs $1. It is express.")
    assert result.summary.total_claims == 3
    assert result.summary.groundedness_score == 66.7


@pytest.mark.parametrize("claim", ["Refunds take 7 calendar days.", "Refunds take 8 business days."])
def test_different_units_and_unrelated_attribute(claim):
    result = check_answer("Refunds take 7 business days. Refund processing starts within 8 days.", claim)
    assert result.claims[0].verdict == ("CONTRADICTED" if "8 business" in claim else "UNSUPPORTED")


@pytest.mark.parametrize("days", [5, 10])
def test_different_bounds_are_not_explicit_contradictions(days):
    claim = f"Refunds arrive within {days} days."
    assert check_answer("Refunds arrive within 7 days.", claim).claims[0].verdict == "UNSUPPORTED"


def test_conflicting_reference():
    result = check_answer("Gift cards are refundable. Gift cards are not refundable.", "Gift cards are refundable.")
    assert result.claims[0].verdict == "UNSUPPORTED"
    assert "conflicting" in result.claims[0].reason


def test_cli_json():
    completed = subprocess.run([sys.executable, "-m", "backend.app.cli", "--example", "mixed", "--json"],
                               check=True, capture_output=True, text=True)
    assert json.loads(completed.stdout)["summary"]["groundedness_score"] == 50.0


def test_adjacent_exception_remains_attached():
    reference = "Members may return devices. Except refurbished devices."
    result = check_answer(reference, "Members may return devices.")
    assert result.claims[0].verdict == "UNSUPPORTED"
    assert result.claims[0].evidence == reference


def test_required_document_waiver_conflicts_with_obligation():
    claim = "Customers do not need proof of purchase."
    result = check_answer("Customers must provide proof of purchase.", claim)
    assert result.claims[0].verdict == "CONTRADICTED"
    assert check_answer("Customers must not provide proof of purchase.", claim).claims[0].verdict == "UNSUPPORTED"


def test_passive_permission_keeps_the_item_and_scope():
    policy = "Customers may return products within 30 days."
    claim = "Products may be returned within 30 days."
    assert check_answer(policy, claim).claims[0].verdict == "SUPPORTED"
    assert check_answer(policy, "Products may be returned within 60 days.").claims[0].verdict == "UNSUPPORTED"
    assert check_answer(policy, "Gift cards may be returned within 30 days.").claims[0].verdict == "UNSUPPORTED"
