const base = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/$/, "");

export type Mode = "rules" | "nli";
export type Verdict = "SUPPORTED" | "UNSUPPORTED" | "CONTRADICTED";

export interface Example {
  id: string;
  title: string;
  reference: string;
  answer: string;
  required_facts: string[];
}

export interface Health {
  status: string;
  model_status: string;
}

export interface ClaimResult {
  id: number;
  claim: string;
  verdict: Verdict;
  evidence_id: string | null;
  evidence: string | null;
  reason: string;
  method: Mode;
  similarity: number | null;
  nli_scores: Record<string, number> | null;
}

export interface Evaluation {
  summary: {
    total_claims: number;
    supported: number;
    unsupported: number;
    contradicted: number;
    groundedness_score: number | null;
    overall_verdict: string;
  };
  claims: ClaimResult[];
  missing_facts: string[];
  warnings: string[];
  verification_mode: Mode;
  model_status: string;
}

export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const timeout = AbortSignal.timeout(path === "/check" ? 60000 : 10000);
  const signal = options?.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  let response: Response;
  try {
    response = await fetch(base + "/api/v1" + path, { ...options, signal, cache: "no-store" });
  } catch (error) {
    if (options?.signal?.aborted) throw error;
    if (timeout.aborted) throw new Error("The request timed out. Try a shorter answer or use Rules.");
    throw new Error("GroundCheck could not reach the local API. Check that the backend is running.");
  }
  if (!response.ok) {
    if (response.status >= 500) throw new Error("The API could not complete the request. Try again.");
    const body = await response.json().catch(() => null);
    if (Array.isArray(body?.detail)) {
      throw new Error(body.detail.map((entry: { field: string; message: string }) =>
        [entry.field, entry.message].filter(Boolean).join(" — ")).join(" "));
    }
    throw new Error(typeof body?.detail === "string" ? body.detail : "The API could not complete the request.");
  }
  try {
    return await response.json();
  } catch {
    throw new Error("Invalid response from the API. Check the backend and retry.");
  }
}
