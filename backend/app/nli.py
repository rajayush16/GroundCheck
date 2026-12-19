"""Optional cached CPU inference with explicit label and length checks."""
import os
from importlib.util import find_spec
from pathlib import Path
from threading import Lock

MODEL_ID = "cross-encoder/nli-deberta-v3-small"
LABELS = {"contradiction", "entailment", "neutral"}
CACHE_DIR = Path(os.getenv("HF_HUB_CACHE", Path(os.getenv(
    "HF_HOME", Path(__file__).resolve().parents[2] / ".cache" / "huggingface"
)) / "hub"))
MAX_TOKENS = 384
BATCH_SIZE = 8
MIN_SCORE = 0.85
_lock = Lock()
_model = None


def model_status() -> str:
    if _model is not None:
        return "loaded"
    if not all(find_spec(name) for name in ("torch", "sentence_transformers", "huggingface_hub")):
        return "dependencies_missing"
    from huggingface_hub import try_to_load_from_cache

    cached = try_to_load_from_cache(MODEL_ID, "model.safetensors", cache_dir=CACHE_DIR)
    return "cached" if isinstance(cached, str) else "download_required"


def get_model(*, local_only: bool = True):
    global _model
    with _lock:
        if _model is None:
            from sentence_transformers import CrossEncoder

            model = CrossEncoder(MODEL_ID, device="cpu", max_length=MAX_TOKENS,
                                 local_files_only=local_only, cache_folder=str(CACHE_DIR))
            if set(model.model.config.id2label.values()) != LABELS:
                raise ValueError("Unexpected NLI model labels")
            model.model.eval()
            _model = model
        return _model


def predict(pairs: list[tuple[str, str]]) -> list[dict[str, float] | None]:
    model = get_model()
    accepted = []
    for index, (premise, hypothesis) in enumerate(pairs):
        ids = model.tokenizer(premise, hypothesis, verbose=False)["input_ids"]
        if len(ids) <= MAX_TOKENS:
            accepted.append((index, premise, hypothesis))
    results = [None] * len(pairs)
    if accepted:
        scores = model.predict([(premise, hypothesis) for _, premise, hypothesis in accepted],
                               batch_size=BATCH_SIZE, apply_softmax=True, show_progress_bar=False)
        for (index, _, _), row in zip(accepted, scores, strict=True):
            results[index] = {model.model.config.id2label[i]: float(value) for i, value in enumerate(row)}
    return results


if __name__ == "__main__":
    get_model(local_only=False)
    print(f"Cached {MODEL_ID} for CPU inference.")
