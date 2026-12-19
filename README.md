# GroundCheck

GroundCheck compares an AI-generated support answer with a supplied policy. It assigns a verdict to each extracted claim and shows the policy excerpt that led to the verdict. The checker runs locally and does not store submitted text.

## Quick start

Install Python 3.11 and Node.js 22.13+ (or Node.js 24+). From the repository root:

```powershell
npm.cmd run start:local
```

Use `npm` in terminals that can run it directly. This command creates `.venv`, installs locked dependencies, and starts both development servers. Open [the dashboard](http://localhost:3000) or [the API documentation](http://localhost:8000/docs). Choose **Partially supported** from **Load example** and click **Analyze answer**. To run installation and startup separately, use `npm run setup` and `npm run dev`.

### Python-only setup

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe -m backend.app.cli --example mixed
```

On macOS and Linux, use `python3.11` and `.venv/bin/python`.

## Example

**Reference** — Standard delivery is free for orders above $100. Express delivery costs $15.

**Answer** — Express delivery costs $15. Customers also receive a free gift with every order.

```text
PARTIALLY_SUPPORTED | 50% | rules
1. [SUPPORTED] Express delivery costs $15.
   The reference states the same policy.
   R2: Express delivery costs $15.
2. [UNSUPPORTED] Customers also receive a free gift with every order.
   Retrieved text does not establish this claim.
   R1: Standard delivery is free for orders above $100.
```

![GroundCheck dashboard showing two claims and a 50% groundedness score](docs/dashboard.png)

## How it works

1. Split the answer into sentence-level claims, separate some clearly independent clauses, and exclude common greetings.
2. Segment the reference into ordered, traceable excerpts. Attach immediately adjacent clauses introduced by explicit exception markers.
3. Fit one TF-IDF representation per reference and rank up to three passages for each claim using cosine similarity.
4. Compare each candidate using conservative rules for normalized matches, explicit negation, matched quantities, and a small set of policy restrictions. Similarity selects evidence for comparison. Support requires a verification rule or a qualifying entailment prediction.
5. In optional NLI mode, batch eligible unresolved pairs for a local DeBERTa cross-encoder. The reported mode reflects whether inference actually ran.
6. Aggregate the claim verdicts and report any explicitly required facts absent from the answer.

The CLI and synchronous FastAPI route call the same Python function, `backend.app.checker.check_answer`. The Next.js dashboard sends JSON to FastAPI and displays and exports the returned report. Per-request fitting keeps the retrieval pipeline simple for short policies and avoids a database or a separate index.

### Verdicts and score

| Verdict | Meaning |
| --- | --- |
| Supported | A supplied policy excerpt establishes the claim. |
| Unsupported | The retrieved excerpts provide insufficient evidence, or applicable clauses conflict. |
| Contradicted | The supplied policy conflicts with the claim. |

Groundedness is `100 × supported claims / total verifiable claims`, rounded to one decimal place. Unsupported and contradicted claims count in the denominator. Greetings are excluded and a greeting-only answer returns `NO_CLAIMS` with a null score. Overall verdicts are fully supported when every claim is supported, partially supported when some are supported, contradicted when no claims are supported and at least one is contradicted, and unsupported otherwise.

Required facts are optional and matched against normalized answer claims. A grounded answer can omit a required fact. Missing facts have no effect on the groundedness score. Off-topic claims are evaluated as unsupported.

### Optional local NLI

Run `npm run setup:ml` once to install PyTorch CPU dependencies and cache the model in `.cache/huggingface`. Downloads can be large. After setup, choose **NLI** in the dashboard or pass `--mode nli` to the CLI. Inference uses local files and can run offline. The model reports entailment, contradiction, and neutral scores. The 0.85 cutoff is a heuristic. Its softmax values are model scores and should not be interpreted as calibrated probabilities of correctness. The rules path handles definite matches first. It screens out unresolved pairs with different quantities, different units, clear subject changes, and conditional qualifiers. Temporal bounds must share the same wording and anchor before a pair reaches the model. If the model is unavailable, the application returns the rules report with a warning.

## CLI and API

From the repository root on Windows:

```powershell
.\.venv\Scripts\python.exe -m backend.app.cli --example supported
.\.venv\Scripts\python.exe -m backend.app.cli --example unsupported
.\.venv\Scripts\python.exe -m backend.app.cli --example mixed --json
.\.venv\Scripts\python.exe -m backend.app.cli --reference policy.txt --answer answer.txt
```

Once the backend is running, send a check to `POST /api/v1/check`. Built-in examples and model readiness are available at `GET /api/v1/examples` and `GET /api/v1/health`.

```bash
curl http://localhost:8000/api/v1/check \
  -H 'Content-Type: application/json' \
  -d '{"reference":"Express delivery costs $15.","answer":"Express delivery costs $15. Shipping is free.","mode":"rules"}'
```

The frontend reads `NEXT_PUBLIC_API_URL` during build or development and defaults to `http://localhost:8000`. Set `GROUNDCHECK_ORIGINS` to a comma-separated list if you use a different frontend origin.

## Testing and evaluation

The Windows setup, mandatory CLI examples, live API, and desktop and mobile browser workflow were verified locally.

```text
npm test
npm run lint
npm run typecheck
npm run build
npm run evaluate
```

Run `python -m pytest -m "not integration"` in the virtual environment for the lightweight backend suite. The cached-model test skips when weights are unavailable. Run `npm run evaluate -- --mode nli` after optional setup to use the same labelled sample with NLI requested.

| Mode requested | Correct / total | Accuracy | Macro F1 |
| --- | ---: | ---: | ---: |
| Rules | 17 / 20 | 85.0% | 0.855 |
| Rules with optional NLI | 18 / 20 | 90.0% | 0.900 |

The model resolved a paraphrase with a shared temporal anchor. Both configurations missed an omitted exception and a conclusion that required linking two clauses. An earlier NLI run exposed unit and subject errors that informed the deterministic guards. The sample is development data and gives no estimate of production accuracy.

The full local backend suite passed 45 tests with the cached CPU model and Hugging Face offline mode enabled.

## Limitations and next improvement

- Compound claims and pronouns can defeat the sentence splitter. Line breaks can separate a sentence copied from a wrapped policy.
- Lexical retrieval can miss paraphrases, especially when there is little term overlap or many nearby clauses in a long policy. The model only sees retrieved candidates.
- Rules handle simple matched numbers and negation. They cannot generally reason about bounds, currency conversion, exceptions, or multiple passages. The policy may permit a narrower time window without stating it.
- Local NLI can make errors on scope and inference. The original customer question is unavailable, so completeness depends on the required facts you supply.

I would improve evidence retrieval for claims that depend on two policy clauses. The sample missed an insurance eligibility claim that required combining activation and account-holder restrictions. I would compare retrieved evidence coverage and verdicts on labelled two-clause policies with nearby distractors.

## AI-assisted development

Codex assisted with implementation, tests, and documentation and ran the local verification commands.

## References

- [scikit-learn TF-IDF](https://scikit-learn.org/stable/modules/generated/sklearn.feature_extraction.text.TfidfVectorizer.html)
- [DeBERTa NLI model card and labels](https://huggingface.co/cross-encoder/nli-deberta-v3-small)
- [Sentence Transformers CrossEncoder](https://www.sbert.net/docs/package_reference/cross_encoder/model.html)
- [FastAPI](https://fastapi.tiangolo.com/) and [Next.js App Router](https://nextjs.org/docs/app)
