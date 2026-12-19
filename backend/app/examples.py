import json
from pathlib import Path


def load_examples() -> list[dict]:
    path = Path(__file__).resolve().parents[1] / "examples" / "cases.json"
    return json.loads(path.read_text(encoding="utf-8"))
