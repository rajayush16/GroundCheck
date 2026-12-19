"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ChevronDown, Github, LoaderCircle, RotateCcw } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import Image from "next/image";
import { Editor } from "@/components/editor";
import { Results } from "@/components/results";
import { Button } from "@/components/ui/button";
import { api, type Evaluation, type Example, type Health, type Mode } from "@/lib/api";

const MAX_REFERENCE = 24000;
const MAX_ANSWER = 8000;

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
  const feedback = useRef<HTMLDivElement>(null);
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
        setHealth(null);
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

  useEffect(() => {
    const panel = feedback.current;
    if ((result || error) && panel && panel.getBoundingClientRect().top > window.innerHeight - 200) {
      panel.scrollIntoView({ block: "start" });
    }
  }, [result, error]);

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
          error instanceof DOMException ? "Could not read the file. Select it again." :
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
      <header className="border-b border-line bg-surface">
        <div className="workspace flex h-15 items-center justify-between">
          <div className="flex items-center gap-2 max-[359px]:gap-1 max-[359px]:text-base text-[18px] font-semibold tracking-tight">
            <Image src="/icon.svg" width={28} height={28} alt="" unoptimized />
            GroundCheck
          </div>
          <div className="flex items-center gap-1 sm:gap-4">
            <span role="status" className="flex items-center gap-2 text-[13px] text-secondary max-[359px]:text-xs">
              <span aria-hidden className={`size-1.5 rounded-full ${connection === "online" ? "bg-positive" : "bg-muted"}`} />
              {connection === "online" ? "API online" : connection === "checking" ? "Checking API" : "API offline"}
            </span>
            <span className="hidden h-4 border-l border-line sm:block" aria-hidden />
            <ThemeToggle />
            <a href="https://github.com/rajayush16/GroundCheck" aria-label="GitHub"
              className="flex min-h-11 min-w-8 items-center justify-center gap-2 rounded text-[13px] font-medium hover:underline">
              <Github size={17} aria-hidden /><span className="hidden sm:inline">GitHub</span>
            </a>
          </div>
        </div>
      </header>
      <main className="workspace pb-12 pt-6 md:pt-9">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-[26px] font-semibold leading-9 tracking-tight sm:text-[28px]">Answer verification</h1>
            <p className="mt-1 text-secondary">Compare an answer against its source and inspect the evidence behind each claim.</p>
          </div>
          <label className="relative">
            <span className="sr-only">Load example</span>
            <select id="example" value={example} onChange={(event) => chooseExample(event.target.value)}
              disabled={!examples.length} className="control max-w-full">
              <option value="" disabled>{examples.length ? "Load example" : "Examples unavailable"}</option>
              {examples.map((item) => (
                <option key={item.id} value={item.id}>{item.id === "mixed" ? "Partially supported" : item.title}</option>
              ))}
            </select>
            <ChevronDown size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" aria-hidden />
          </label>
        </div>
        <form onSubmit={analyze} onKeyDown={(event) => {
          if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) {
            event.preventDefault();
            if (!event.repeat) event.currentTarget.requestSubmit();
          }
        }}>
          <div className="grid divide-y divide-line overflow-hidden rounded-lg border border-control bg-surface md:h-[388px] md:min-h-72 md:resize-y md:grid-cols-2 md:divide-x md:divide-y-0">
            <Editor id="reference" label="Reference document" text={reference} max={MAX_REFERENCE}
              placeholder="Paste the policy or source text here…" onFile={upload}
              onChange={(text) => { invalidate(); setExample(""); setReference(text); }} />
            <Editor id="answer" label="AI-generated answer" text={answer} max={MAX_ANSWER}
              placeholder="Paste the answer you want to check…"
              onChange={(text) => { invalidate(); setExample(""); setAnswer(text); }} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 max-md:basis-full">
              <label htmlFor="mode" className="text-[13px] font-medium">Verification mode</label>
              <div className="relative">
                <select id="mode" value={mode} aria-describedby="mode-help" className="control min-w-22"
                  onChange={(event) => { invalidate(); setMode(event.target.value as Mode); }}>
                  <option value="rules">Rules</option>
                  <option value="nli">NLI</option>
                </select>
                <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" aria-hidden />
              </div>
              <p id="mode-help" className="max-w-xs text-[13px] leading-5 text-muted max-lg:w-full">
                {mode === "rules" ? "Deterministic checks" : connection === "offline" ? "Reconnect the API to check model availability." :
                  !health ? "Checking local model availability…" :
                  nliReady ? "Local semantic inference" :
                  "Model unavailable. Run npm run setup:ml to cache it. Checks will use Rules until it’s ready."}
              </p>
            </div>
            <div className="flex items-center gap-2 max-md:w-full">
              <Button variant="ghost" onClick={reset}><RotateCcw size={14} aria-hidden />Reset</Button>
              <Button type="submit" disabled={busy || !reference.trim() || !answer.trim()}
                aria-keyshortcuts="Control+Enter Meta+Enter" className="min-h-10 gap-3 px-4 text-sm max-md:flex-1">
                {busy && <LoaderCircle size={16} className="animate-spin" aria-hidden />}
                {busy ? "Analyzing…" : "Analyze answer"}
                {!busy && <kbd aria-hidden className="hidden rounded border border-surface/30 px-1.5 font-mono text-xs sm:inline">Ctrl ↵</kbd>}
              </Button>
            </div>
          </div>
          <details className="group border-y border-line">
            <summary className="flex min-h-11 w-fit list-none items-center gap-2 text-[13px] font-medium [&::-webkit-details-marker]:hidden">
              <ChevronDown size={14} className="-rotate-90 group-open:rotate-0" aria-hidden />
              Required facts
              {facts.trim() && <span className="font-mono text-xs text-secondary">{facts.split(/\r?\n/).filter((fact) => fact.trim()).length}</span>}
            </summary>
            <label htmlFor="facts" className="block text-[13px] text-secondary">Enter one fact per line, up to 20 facts of 500 characters each.</label>
            <textarea id="facts" className="mb-4 mt-2 min-h-24 w-full rounded-md border border-line bg-surface p-3 text-base md:text-sm"
              value={facts} onChange={(event) => { invalidate(); setExample(""); setFacts(event.target.value); }} maxLength={10020} />
          </details>
        </form>
        <div role="status" aria-atomic="true" className="sr-only">
          {busy ? "Analyzing claims and retrieving evidence…" : result && `Analysis complete. ${result.data.summary.supported} of ${result.data.summary.total_claims} claims supported.`}
        </div>
        <div ref={feedback} className="flow-root scroll-mt-4">
          {error && <p role="alert" className="my-4 border-l-2 border-negative pl-3 text-negative">{error}</p>}
          {result ? <Results key={result.id} result={result.data} /> : !busy && !error && (
            <p className="py-6 text-[13px] text-muted">Run an analysis to inspect claim verdicts and supporting evidence.</p>
          )}
        </div>
      </main>
    </>
  );
}
