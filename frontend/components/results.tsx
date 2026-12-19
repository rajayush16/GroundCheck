"use client";

import { useState } from "react";
import { ChevronDown, CircleAlert, CircleCheck, CircleX, Copy, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ClaimResult, Evaluation, Verdict } from "@/lib/api";

const verdicts = {
  SUPPORTED: { label: "Supported", color: "text-positive", icon: CircleCheck, count: "supported" },
  UNSUPPORTED: { label: "Unsupported", color: "text-caution", icon: CircleAlert, count: "unsupported" },
  CONTRADICTED: { label: "Contradicted", color: "text-negative", icon: CircleX, count: "contradicted" },
} as const;
const categories = Object.keys(verdicts) as Verdict[];

function ClaimRow({ item }: { item: ClaimResult }) {
  const { icon: Icon, label, color } = verdicts[item.verdict];
  return (
    <li>
      <details className="group">
        <summary className="claim-grid focus-visible:outline-offset-[-2px] cursor-pointer list-none py-4 hover:bg-zinc-50 group-open:bg-zinc-50 [&::-webkit-details-marker]:hidden">
          <span className="font-mono text-xs text-muted">#{item.id}</span>
          <span className="col-span-full whitespace-pre-wrap leading-6 md:col-auto">{item.claim}</span>
          <span className={`col-start-2 row-start-1 inline-flex md:col-auto items-center gap-1.5 text-[13px] font-medium md:row-auto ${color}`}>
            <Icon size={15} aria-hidden />{label}
          </span>
          <span className="col-span-full flex min-w-0 items-center gap-2 text-[13px] text-secondary md:col-auto">
            {item.evidence_id && <span className="shrink-0 whitespace-nowrap font-mono text-xs">{item.evidence_id}</span>}
            <span className="truncate">{item.evidence ?? "No excerpt"}</span>
          </span>
          <ChevronDown size={15} aria-hidden className="col-start-3 row-start-1 justify-self-end text-secondary group-open:rotate-180 md:col-auto md:row-auto" />
        </summary>
        <div className="space-y-3 bg-zinc-50 px-4 pb-4 md:pl-20">
          <p className="leading-6">{item.reason}</p>
          {item.evidence && (
            <blockquote className={`border-l-2 pl-3 ${item.verdict === "UNSUPPORTED" ? "text-muted" : color}`}>
              <span className="text-xs font-medium">
                {item.verdict === "CONTRADICTED" ? "Conflicting excerpt" :
                  item.verdict === "SUPPORTED" ? "Supporting excerpt" : "Closest retrieved excerpt"}
                <span className="ml-2 font-mono">{item.evidence_id}</span>
              </span>
              <p className="mt-1 whitespace-pre-wrap leading-6 text-ink">{item.evidence}</p>
            </blockquote>
          )}
          <div className="flex flex-wrap gap-x-5 gap-y-1 font-mono text-xs text-secondary">
            <span>Method {item.method.toUpperCase()}</span>
            {item.similarity !== null && <span>Cosine similarity {item.similarity.toFixed(3)}</span>}
            {item.nli_scores && <span>NLI scores · {Object.entries(item.nli_scores).map(([key, value]) =>
              `${key} ${value.toFixed(3)}`).join(" · ")}</span>}
          </div>
        </div>
      </details>
    </li>
  );
}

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
    <section aria-labelledby="results-title" className="mt-6 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 id="results-title" className="text-base font-semibold">Analysis results</h2>
        <div className="flex flex-wrap items-center gap-1">
          <Button variant="ghost" onClick={copy}><Copy size={14} aria-hidden />Copy JSON</Button>
          <Button variant="outline" onClick={download}><Download size={14} aria-hidden />Download JSON</Button>
        </div>
      </div>
      {exportStatus && <p role="status" className="mt-2 text-right text-[13px] text-secondary">{exportStatus}</p>}
      {result.warnings.map((warning) => (
        <p key={warning} role="status" className="mt-3 border-l-2 border-caution pl-3 text-caution">{warning}</p>
      ))}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 py-4">
        <div className="flex items-baseline gap-2">
          <strong className="text-[28px] font-semibold tracking-tight">{score === null ? "—" : score + "%"}</strong>
          <span className="text-secondary">groundedness</span>
        </div>
        <span className="text-sm font-medium">{overall[summary.overall_verdict]}</span>
        <span className="text-[13px] text-secondary">{summary.supported} of {summary.total_claims} claims supported</span>
        <span className="font-mono text-xs text-muted sm:ml-auto">{result.verification_mode.toUpperCase()} mode</span>
      </div>
      {claims.length > 0 && (
        <>
          <div aria-hidden className="flex h-1 gap-px overflow-hidden rounded-sm">
            {categories.map((key) => {
              const { count, color } = verdicts[key];
              return summary[count] > 0 && (
                <span key={key} className={`bg-current ${color}`} style={{ flex: summary[count] }} />
              );
            })}
          </div>
          <div role="group" aria-label="Filter claims" className="grid grid-cols-2 gap-x-3 py-2 min-[380px]:flex min-[380px]:flex-wrap sm:gap-x-5">
            {(["ALL", ...categories] as const).map((key) => (
              <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
                className="flex min-h-10 items-center gap-1.5 border-b-2 border-transparent text-[13px] text-secondary hover:text-ink aria-pressed:border-ink aria-pressed:font-medium aria-pressed:text-ink pointer-coarse:min-h-11">
                {key === "ALL" ? "All" : verdicts[key].label}
                <span className={`font-mono text-xs ${key === "ALL" ? "" : verdicts[key].color}`}>
                  {key === "ALL" ? claims.length : summary[verdicts[key].count]}
                </span>
              </button>
            ))}
          </div>
          <div className="overflow-hidden rounded-md border border-line bg-surface">
            <div aria-hidden className="claim-grid hidden border-b border-line bg-canvas py-2 text-xs font-medium text-secondary md:grid">
              <span>ID</span><span>Claim</span><span>Verdict</span><span>Evidence</span>
            </div>
            {filtered.length === 0 && <p role="status" className="p-4 text-secondary">No claims match this filter.</p>}
            <ol className="divide-y divide-line">
              {filtered.map((item) => <ClaimRow key={item.id} item={item} />)}
            </ol>
          </div>
        </>
      )}
      {result.missing_facts.length > 0 && (
        <div className="mt-6 border-t border-line pt-4">
          <h3 className="text-[15px] font-medium">Missing required facts</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-secondary">
            {result.missing_facts.map((fact, index) => <li key={index}>{fact}</li>)}
          </ul>
        </div>
      )}
    </section>
  );
}
