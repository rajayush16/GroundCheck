"""Run GroundCheck against example inputs or UTF-8 text files."""
import argparse
import json
from dataclasses import asdict
from pathlib import Path

from .checker import check_answer
from .examples import load_examples


def main() -> None:
    examples = {example["id"]: example for example in load_examples()}
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--example", choices=examples)
    source.add_argument("--reference", type=Path)
    parser.add_argument("--answer", type=Path)
    parser.add_argument("--mode", choices=["rules", "nli"], default="rules")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()
    if bool(args.reference) != bool(args.answer):
        parser.error("--reference and --answer must be used together")
    try:
        if args.example:
            item = examples[args.example]
            result = check_answer(item["reference"], item["answer"], args.mode, item["required_facts"])
        else:
            result = check_answer(args.reference.read_text(encoding="utf-8-sig"),
                                  args.answer.read_text(encoding="utf-8-sig"), args.mode)
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
    if args.json:
        print(json.dumps(asdict(result), indent=2))
        return
    score = result.summary.groundedness_score
    score_text = f"{score:g}%" if score is not None else "no verifiable claims"
    print(f"{result.summary.overall_verdict} | {score_text} | {result.verification_mode}")
    for item in result.claims:
        print(f"{item.id}. [{item.verdict}] {item.claim}")
        print(f"   {item.reason}")
        if item.evidence:
            print(f"   {item.evidence_id}: {item.evidence}")
    for fact in result.missing_facts:
        print(f"Missing required fact: {fact}")
    for warning in result.warnings:
        print(f"Warning: {warning}")


if __name__ == "__main__":
    main()
