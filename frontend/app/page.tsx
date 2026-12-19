"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowDownToLine, ArrowRight, BookOpen, FileText, Github, ListChecks, LoaderCircle, RotateCcw, ShieldCheck, Sparkles } from "lucide-react";
import { Results } from "@/components/results";
import { Button } from "@/components/ui/button";
import { api, type Evaluation, type Example, type Health, type Mode } from "@/lib/api";

const MAX_REFERENCE = 24000;
const MAX_ANSWER = 8000;

function Editor({ id, label, text, max, placeholder, onChange, onFile }: {
  id: string; label: string; text: string; max: number; placeholder: string;
  onChange: (text: string) => void; onFile?: (file: File) => void;
}) {
  const Icon = id === "reference" ? BookOpen : FileText;
  return (
    <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-1 border-b border-slate-100 px-4">
        <label htmlFor={id} className="flex items-center gap-2.5 text-sm font-semibold">
          <Icon size={17} className="text-teal-800" aria-hidden />{label}
        </label>
        <div className="flex items-center">
          {onFile && <label className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs font-medium text-slate-600 hover:bg-slate-100 focus-within:outline-2 focus-within:outline-teal-700">
            <ArrowDownToLine size={13} aria-hidden /> Upload TXT
            <input type="file" aria-label="Upload TXT reference" accept=".txt,text/plain" className="sr-only" onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              if (file) onFile(file);
              event.currentTarget.value = "";
            }} />
          </label>}
          <Button variant="ghost" className="min-h-8 px-2 text-xs" onClick={() => onChange("")}
            aria-label={`Clear ${label.toLowerCase()}`} disabled={!text}>Clear</Button>
        </div>
      </div>
      <textarea id={id} value={text} onChange={(event) => onChange(event.target.value)}
        aria-describedby={id + "-count"} placeholder={placeholder} maxLength={max}
        className="block min-h-49 w-full resize-y px-4 py-4 text-sm leading-6 placeholder:text-slate-500" />
      <div id={id + "-count"} className="border-t border-slate-100 px-4 py-2.5 text-right font-mono text-[11px] text-slate-600">
        {text.length.toLocaleString("en-US")} / {max.toLocaleString("en-US")}
      </div>
    </div>
  );
}

export default function Home() {
  const [reference, setReference] = useState("");
  const [answer, setAnswer] = useState("");
  const [facts, setFacts] = useState("");
  const [mode, setMode] = useState<Mode>("rules");
  const [example, setExample] = useState("");
  const [examples, setExamples] = useState<Example[]>([]);
  const [health, setHealth] = useState<Health | null>(null);
  const [result, setResult] = useState<{ id: number; data: Evaluation } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [connection, setConnection] = useState<"checking" | "online" | "offline">("checking");
  const request = useRef<AbortController | null>(null);
  const uploadVersion = useRef(0);
  const submission = useRef(0);
  const nliReady = health?.model_status === "cached" || health?.model_status === "loaded";

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    async function connect() {
      const [healthResult, examplesResult] = await Promise.allSettled([
        api<Health>("/health", { signal: controller.signal }),
        api<Example[]>("/examples", { signal: controller.signal }),
      ]);
      if (!active) return;
      if (healthResult.status === "fulfilled") {
        setHealth(healthResult.value);
        setConnection(healthResult.value.status === "ok" ? "online" : "offline");
      } else {
        setConnection("offline");
      }
      if (examplesResult.status === "fulfilled") setExamples(examplesResult.value);
    }
    void connect();
    const timer = window.setInterval(connect, 15000);
    return () => {
      active = false;
      window.clearInterval(timer);
      controller.abort();
      request.current?.abort();
    };
  }, []);

  function invalidate() {
    uploadVersion.current++;
    request.current?.abort();
    request.current = null;
    setBusy(false);
    setResult(null);
    setError("");
  }

  function chooseExample(id: string) {
    const inputs = examples.find((item) => item.id === id);
    if (!inputs) return;
    invalidate();
    setExample(id);
    setReference(inputs.reference);
    setAnswer(inputs.answer);
    setFacts(inputs.required_facts.join("\n"));
  }

  function reset() {
    invalidate();
    setReference("");
    setAnswer("");
    setFacts("");
    setMode("rules");
    setExample("");
  }

  async function upload(file: File) {
    const version = ++uploadVersion.current;
    try {
      if (!file.name.toLowerCase().endsWith(".txt") || file.size > MAX_REFERENCE * 4) {
        throw new Error("Choose a TXT file within the reference limit.");
      }
      const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      if (uploadVersion.current !== version) return;
      if (text.length > MAX_REFERENCE || !text.trim() || text.includes("\u0000")) {
        throw new Error("The TXT file must contain readable text within the reference limit.");
      }
      invalidate();
      setExample("");
      setReference(text);
    } catch (error) {
      if (uploadVersion.current === version) {
        setError(error instanceof TypeError ? "Save the TXT file as UTF-8 and try again." :
          error instanceof Error ? error.message : "Could not read the selected file.");
      }
    }
  }

  async function analyze(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reference.trim() || !answer.trim() || request.current) return;
    const requiredFacts = facts.split(/\r?\n/).map((fact) => fact.trim()).filter(Boolean);
    if (requiredFacts.length > 20 || requiredFacts.some((fact) => fact.length > 500)) {
      setError("Enter up to 20 required facts, each at most 500 characters.");
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const data = await api<Evaluation>("/check", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
        body: JSON.stringify({ reference, answer, mode, required_facts: requiredFacts }),
      });
      if (request.current === controller) setResult({ id: ++submission.current, data });
    } catch (error) {
      if (request.current === controller) setError(error instanceof Error ? error.message : "Evaluation failed.");
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-7">
          <div className="flex items-center gap-2.5">
            <div className="grid size-9 place-items-center rounded-lg bg-teal-900 text-white">
              <ShieldCheck size={21} aria-hidden />
            </div>
            <div>
              <span className="block text-base font-bold leading-tight tracking-tight">GroundCheck</span>
              <span className="hidden text-xs text-slate-600 sm:block">Verify every claim. Ground every answer.</span>
            </div>
          </div>
          <div className="flex items-center gap-3 text-sm sm:gap-5">
            <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600" role="status">
              <span aria-hidden className={`size-1.5 rounded-full ${connection === "online" ? "bg-emerald-600" : "bg-slate-400"}`} />
              {connection === "online" ? "API online" : connection === "checking" ? "Checking API" : "API offline"}
            </span>
            <a href="https://github.com/rajayush16/GroundCheck" className="flex items-center gap-1.5 rounded-md font-medium hover:text-teal-800">
              <Github size={17} aria-hidden /><span className="hidden sm:inline">GitHub</span><span className="sr-only sm:hidden">GitHub</span>
            </a>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-6 px-4 pb-10 pt-8 sm:px-7 sm:pt-12">
        <div>
          <h1 className="max-w-3xl text-3xl font-semibold leading-tight tracking-tight sm:text-[2.5rem]">Check how well an AI answer is grounded.</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
            Compare an AI-generated answer against a reference document and identify unsupported or contradictory claims.
          </p>
        </div>
        <form onSubmit={analyze} className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3">
            <label htmlFor="example" className="flex items-center gap-2 pr-2 text-sm font-semibold text-teal-900">
              <Sparkles size={16} aria-hidden /> Try an example
            </label>
            <select id="example" value={example} onChange={(event) => chooseExample(event.target.value)}
              disabled={!examples.length} className="min-h-9 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-sm text-slate-700">
              <option value="" disabled>{examples.length ? "Select an example" : "Examples unavailable"}</option>
              {examples.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Editor id="reference" label="Reference document" text={reference} max={MAX_REFERENCE}
              placeholder="Paste the policy or source text here…" onFile={upload}
              onChange={(text) => { invalidate(); setExample(""); setReference(text); }} />
            <Editor id="answer" label="AI-generated answer" text={answer} max={MAX_ANSWER}
              placeholder="Paste the answer you want to check…"
              onChange={(text) => { invalidate(); setExample(""); setAnswer(text); }} />
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="min-w-0">
                <label htmlFor="mode" className="block text-sm font-semibold">Verification mode</label>
                <div className="mt-2 flex flex-wrap items-center gap-2.5">
                  <select id="mode" value={mode} onChange={(event) => { invalidate(); setMode(event.target.value as Mode); }}
                    className="min-h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm">
                    <option value="rules">Rules</option><option value="nli">NLI</option>
                  </select>
                  <p className="max-w-sm text-xs leading-5 text-slate-600">
                    {mode === "rules" ? "Deterministic checks without a model download." :
                      nliReady ? "Cached local model for semantic inference." :
                      "Model unavailable. Run npm run setup:ml to cache it. Checks will use Rules until it’s ready."}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={reset}><RotateCcw size={15} aria-hidden />Reset</Button>
                <Button type="submit" disabled={busy || !reference.trim() || !answer.trim()}>
                  {busy ? <LoaderCircle size={16} className="animate-spin" aria-hidden /> : <ArrowRight size={16} aria-hidden />}
                  {busy ? "Analyzing…" : "Analyze Answer"}
                </Button>
              </div>
            </div>
            <details className="mt-4 border-t border-slate-100 pt-3">
              <summary className="w-fit cursor-pointer text-sm font-medium text-slate-600">Required facts (optional)</summary>
              <label htmlFor="facts" className="mt-3 block text-xs text-slate-600">Enter one fact per line.</label>
              <textarea id="facts" className="mt-2 min-h-20 w-full rounded-lg border border-slate-200 p-3 text-sm"
                value={facts} onChange={(event) => { invalidate(); setFacts(event.target.value); }} maxLength={10020} />
            </details>
          </div>
          {busy && <p role="status" className="text-sm text-slate-700">Analyzing claims and retrieving evidence…</p>}
          {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">{error}</p>}
        </form>
        {result ? <Results key={result.id} result={result.data} /> : !busy && (
          <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-300 px-4 py-4 text-sm text-slate-600">
            <ListChecks size={21} className="shrink-0 text-teal-800" aria-hidden />
            <p>Run an analysis to see the groundedness score, claim verdicts and evidence.</p>
          </div>
        )}
      </main>
    </>
  );
}
