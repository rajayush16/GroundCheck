from fastapi.testclient import TestClient
import pytest

from backend.app.api import MAX_REFERENCE, app

client = TestClient(app)
BASE = {"reference": "Express delivery costs $15.",
        "answer": "Express delivery costs $15. All orders come with gifts."}


def test_check_mixed_example():
    response = client.post("/api/v1/check", json=BASE, headers={"Origin": "http://localhost:3000"})
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"
    result = response.json()
    assert result["summary"]["groundedness_score"] == 50
    assert result["claims"][0]["evidence"] == BASE["reference"]


@pytest.mark.parametrize("changes", [
    {"reference": ""}, {"answer": " "}, {"mode": "remote"}, {"required_facts": [" "]},
    {"reference": "a" * (MAX_REFERENCE + 1)}, {"required_facts": [5]}, {"answer": None},
])
def test_validation_never_echoes_submitted_text(changes):
    response = client.post("/api/v1/check", json={**BASE, **changes})
    assert response.status_code == 422
    assert "input" not in response.json()["detail"][0]
    assert BASE["reference"] not in response.text


def test_missing_required_fields():
    assert client.post("/api/v1/check", json={}).status_code == 422


def test_examples_and_health():
    assert client.get("/api/v1/health").json()["status"] == "ok"
    examples = client.get("/api/v1/examples").json()
    assert any(item["id"] == "mixed" for item in examples)
    assert "expected" not in examples[0]
