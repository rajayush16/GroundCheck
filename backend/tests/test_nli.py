import pytest

from backend.app import nli
from backend.app.checker import check_answer


def test_missing_model_falls_back(monkeypatch):
    monkeypatch.setattr(nli, "model_status", lambda: "dependencies_missing")
    result = check_answer("Delivery costs $5.", "Delivery costs $5.", "nli")
    assert result.verification_mode == "rules"
    assert result.model_status == "dependencies_missing"
    assert result.warnings and result.claims[0].nli_scores is None


def test_model_does_not_override_numeric_rule(monkeypatch):
    monkeypatch.setattr(nli, "model_status", lambda: "cached")
    monkeypatch.setattr(nli, "predict", lambda _: pytest.fail("Known conflicts should skip NLI"))
    result = check_answer("Delivery costs $5.", "Delivery costs $9.", "nli")
    assert result.claims[0].verdict == "CONTRADICTED"


def test_semantic_scores_are_attached(monkeypatch):
    monkeypatch.setattr(nli, "model_status", lambda: "cached")
    scores = {"entailment": 0.9, "contradiction": 0.04, "neutral": 0.06}
    monkeypatch.setattr(nli, "predict", lambda pairs: [scores] * len(pairs))
    result = check_answer("Members may terminate their subscription.",
                          "Members can cancel their subscription.", "nli")
    assert result.claims[0].verdict == "SUPPORTED"
    assert result.claims[0].nli_scores == scores


@pytest.mark.integration
def test_real_cached_model():
    if nli.model_status() not in {"cached", "loaded"}:
        pytest.skip("Optional model weights are not cached")
    [scores] = nli.predict([("The parcel is broken.", "The parcel is damaged.")])
    assert max(scores, key=scores.get) == "entailment"
    assert sum(scores.values()) == pytest.approx(1.0, abs=1e-5)


@pytest.mark.parametrize("reference,claim", [
    ("Replacement parts arrive in 4 business days.", "Replacement parts arrive in 4 calendar days."),
    ("The basic plan includes phone support.", "The premium plan includes phone support."),
])
def test_nli_skips_different_units_and_subjects(monkeypatch, reference, claim):
    monkeypatch.setattr(nli, "model_status", lambda: "cached")
    monkeypatch.setattr(nli, "predict", lambda _: pytest.fail("Protected mismatches should skip NLI"))
    result = check_answer(reference, claim, "nli")
    assert result.claims[0].verdict == "UNSUPPORTED"
    assert result.verification_mode == "rules"


def test_nli_bounds_require_the_same_temporal_anchor():
    from backend.app.rules import eligible_for_nli

    reference = "Returns require a photo before shipment."
    assert eligible_for_nli(reference, "Take a picture before shipment.")
    assert not eligible_for_nli(reference, "Take a picture after shipment.")
    assert not eligible_for_nli(reference, "Take a picture before purchase.")
