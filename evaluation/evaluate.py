"""Measure single-claim verdicts against a small annotated sample."""
import argparse
import json
from pathlib import Path

from sklearn.metrics import classification_report, confusion_matrix

from backend.app.checker import check_answer

LABELS = ["SUPPORTED", "UNSUPPORTED", "CONTRADICTED"]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mode", choices=["rules", "nli"], default="rules")
    mode = parser.parse_args().mode
    cases = json.loads(Path(__file__).with_name("dataset.json").read_text(encoding="utf-8"))
    expected, predicted, modes = [], [], set()
    for item in cases:
        result = check_answer(item["reference"], item["answer"], mode)
        if len(result.claims) != 1:
            raise ValueError(f"{item['id']} should produce exactly one claim")
        expected.append(item["expected"])
        predicted.append(result.claims[0].verdict)
        modes.add(result.verification_mode)
    correct = sum(a == b for a, b in zip(expected, predicted, strict=True))
    print(f"Executed: {', '.join(sorted(modes))}. Correct: {correct}/{len(cases)}. "
          f"Incorrect: {len(cases) - correct}. Accuracy: {correct / len(cases):.1%}.")
    print(classification_report(expected, predicted, labels=LABELS, zero_division=0, digits=3))
    print("Confusion matrix (rows expected; columns predicted)", LABELS)
    print(confusion_matrix(expected, predicted, labels=LABELS))
    for item, actual in zip(cases, predicted, strict=True):
        if item["expected"] != actual:
            print(f"{item['id']}: expected {item['expected']}; got {actual}")


if __name__ == "__main__":
    main()
