from backend.app.text import extract_claims, reference_passages


def test_bullets_decimals_and_greetings():
    assert extract_claims("Hello!\n1. Delivery costs $2.50.\n- Tax is 7.5%.") == [
        "Delivery costs $2.50.", "Tax is 7.5%."
    ]


def test_independent_clauses_and_joined_objects():
    assert extract_claims(
        "Customers may cancel, and they receive $20. Customers must provide a name and email."
    ) == [
        "Customers may cancel", "they receive $20.",
        "Customers must provide a name and email.",
    ]


def test_reference_ids_and_abbreviations():
    passages = reference_passages("  Dr. Smith handles claims.\nRefunds  take 7 days.")
    assert [(p.id, p.text) for p in passages] == [
        ("R1", "Dr. Smith handles claims."), ("R2", "Refunds  take 7 days."),
    ]
