"use client";

import { useState } from "react";
import { CircleAlert, CircleCheck, CircleHelp, Clipboard, Download, ListChecks, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Evaluation, Verdict } from "@/lib/api";

const verdicts = {
  SUPPORTED: { label: "Supported", color: "bg-emerald-50 text-emerald-800", icon: CircleCheck },
  UNSUPPORTED: { label: "Unsupported", color: "bg-amber-50 text-amber-900", icon: CircleHelp },
  CONTRADICTED: { label: "Contradicted", color: "bg-red-50 text-red-800", icon: CircleAlert },
};
const overall: Record<string, string> = {
  FULLY_SUPPORTED: "Fully supported",
  PARTIALLY_SUPPORTED: "Partially supported",
  UNSUPPORTED: "Unsupported",
  CONTRADICTED: "Contradicted",
  NO_CLAIMS: "No verifiable claims",
};

export function Results({ result }: { result: Evaluation }) {
  const [filter, setFilter] = useState<Verdict | "ALL">("ALL");
  const [exportStatus, setExportStatus] = useState("");
  const { summary, claims } = result;
  const score = summary.groundedness_score;
  const json = JSON.stringify(result, null, 2);
  const filtered = claims.filter(({ verdict }) => filter === "ALL" || verdict === filter);

  function download() {
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "groundcheck-report.json";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(json);
      setExportStatus("JSON copied.");
    } catch {
      setExportStatus("Clipboard unavailable. Use Download JSON.");
    }
  }

  return (
    <section aria-labelledby="results-title" className="space-y-4 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="results-title" className="flex items-center gap-2 text-xl font-semibold tracking-tight">
          <ListChecks size={21} aria-hidden /> Evaluation results
        </h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={copy}><Clipboard size={15} aria-hidden /> Copy JSON</Button>
          <Button variant="outline" onClick={download}><Download size={15} aria-hidden /> Download JSON</Button>
        </div>
      </div>
      {exportStatus && <p role="status" className="text-sm text-slate-600">{exportStatus}</p>}
      {result.warnings.map((warning) => (
        <div role="status" key={warning} className="flex items-start gap-2 rounded-xl bg-amber-50 p-4 text-sm text-amber-950">
          <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden />{warning}
        </div>
      ))}
      <div className="grid gap-6 rounded-xl border border-slate-200 bg-white p-5 md:grid-cols-[1.1fr_1fr] md:p-6">
        <div>
          <div className="flex items-baseline gap-3">
            <span className="text-4xl font-semibold tracking-tight text-teal-900">{score === null ? "—" : score + "%"}</span>
            <span className="text-sm font-medium text-slate-600">groundedness</span>
          </div>
          {score !== null && (
            <progress aria-label="Groundedness" value={score} max={100}
              className="mt-4 h-2 w-full appearance-none overflow-hidden rounded-full [&::-moz-progress-bar]:bg-teal-700 [&::-webkit-progress-bar]:bg-teal-50 [&::-webkit-progress-value]:bg-teal-700" />
          )}
          <p className="mt-3 text-sm text-slate-600">{summary.supported} of {summary.total_claims} claims supported · {result.verification_mode.toUpperCase()} mode</p>
        </div>
        <div>
          <p className="mb-3 text-sm font-semibold">{overall[summary.overall_verdict]}</p>
          <dl className="grid grid-cols-3 gap-2">
            {([["Supported", summary.supported, "text-emerald-800"], ["Unsupported", summary.unsupported, "text-amber-900"], ["Contradicted", summary.contradicted, "text-red-800"]] as const).map(([label, count, color]) => (
              <div key={label} className="rounded-lg bg-slate-50 p-2.5">
                <dt className="break-words text-xs text-slate-600">{label}</dt>
                <dd className={`mt-1 text-xl font-semibold ${color}`}>{count}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      {result.missing_facts.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="font-semibold">Missing required facts</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
            {result.missing_facts.map((fact, index) => <li key={index}>{fact}</li>)}
          </ul>
        </div>
      )}
      {claims.length > 0 && (
        <>
          <div aria-label="Filter claims" className="flex flex-wrap gap-2">
            <Button variant="outline" aria-pressed={filter === "ALL"} onClick={() => setFilter("ALL")}
              className={filter === "ALL" ? "border-teal-700 text-teal-900" : ""}>All ({claims.length})</Button>
            {(Object.keys(verdicts) as Verdict[]).map((verdict) => (
              <Button key={verdict} variant="outline" aria-pressed={filter === verdict} onClick={() => setFilter(verdict)}
                className={filter === verdict ? "border-teal-700 text-teal-900" : ""}>
                {verdicts[verdict].label} ({summary[verdict.toLowerCase() as Lowercase<Verdict>]})
              </Button>
            ))}
          </div>
          {filtered.length === 0 && <p className="text-sm text-slate-600">No claims match this filter.</p>}
          <ol className="space-y-3">
            {filtered.map((item) => {
              const { icon: Icon, label, color } = verdicts[item.verdict];
              return (
                <li key={item.id} className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 [overflow-wrap:anywhere]">
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-slate-600">Claim {item.id}</span>
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${color}`}>
                      <Icon size={14} aria-hidden />{label}
                    </span>
                  </div>
                  <h3 className="font-semibold">{item.claim}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">{item.reason}</p>
                  {item.evidence && (
                    <blockquote className="mt-3 whitespace-pre-wrap rounded-r-lg border-l-2 border-teal-600 bg-slate-50 px-3 py-2 text-sm text-slate-700">
                      <span className="mr-2 font-mono text-xs font-semibold text-teal-900">{item.evidence_id}</span>{item.evidence}
                    </blockquote>
                  )}
                  <details className="mt-3 text-sm text-slate-600">
                    <summary className="w-fit cursor-pointer">Technical details</summary>
                    <p className="mt-2">Method {item.method.toUpperCase()}
                      {item.similarity !== null && ` · cosine similarity ${item.similarity.toFixed(3)}`}
                    </p>
                    {item.nli_scores && <p>Model scores {Object.entries(item.nli_scores).map(([key, value]) => `${key} ${value.toFixed(3)}`).join(" · ")}</p>}
                  </details>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </section>
  );
}
