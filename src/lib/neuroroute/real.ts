/**
 * Real-model inference path (Groq, OpenAI-compatible API).
 * Unlike engine.ts (a deterministic simulation), every latency, token count and cost returned here is MEASURED
 * from real HTTP calls. Pure TypeScript: `fetch`, sleep and the API key are injected, so it is unit-testable.
 */
import { liveAnswer } from "../live-apis";
import { routingText, type ChatTurn } from "./conversation";
import {
  estimate,
  evaluateArithmetic,
  retrieve,
  type Assessment,
  type LiveTool,
  type Tier,
} from "./engine";

export interface RealModel {
  id: string;
  inPerM: number;
  outPerM: number;
  /** Extra request fields this model needs, e.g. a low reasoning effort. */
  extraBody?: Record<string, unknown>;
  /** Tokens added to every budget for models that think before answering; thinking counts as output. */
  reasoningReserve?: number;
}
/** USD per 1M tokens. Verify against Groq's current pricing before quoting cost numbers. */
export const REAL_MODELS: Record<"small" | "large", RealModel> = {
  small: {
    id: "openai/gpt-oss-20b",
    inPerM: 0.075,
    outPerM: 0.3,
    extraBody: { reasoning_effort: "low" },
    reasoningReserve: 400,
  },
  large: {
    id: "openai/gpt-oss-120b",
    inPerM: 0.15,
    outPerM: 0.6,
    extraBody: { reasoning_effort: "low" },
    reasoningReserve: 600,
  },
};
/** Retrieval score (engine.retrieve scale) above which a knowledge-base passage is used as context. Untuned. */
export const RELEVANT_SCORE = 0.3;

export interface RealConfig {
  apiKey: string;
  baseUrl?: string;
  models?: { small: RealModel; large: RealModel };
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  maxRetries?: number;
  sleep?: (ms: number) => Promise<void>;
  /** Live-data tool (weather, air quality, crypto, exchange rates, Wikipedia). Defaults to the public-API helpers; injectable for tests. */
  liveImpl?: (query: string, tool: LiveTool) => Promise<string>;
}

export interface RunOptions {
  history?: ChatTurn[];
  /** Conversational spoken-style answers (used by the Copilot). */
  voice?: boolean;
}

export interface ModelCall {
  text: string;
  latencyMs: number;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
  model: string;
  attempts: number;
}

export class ModelError extends Error {
  status: number | undefined;
  retryable: boolean;
  retryAfterMs: number | undefined;
  constructor(message: string, status?: number, retryable = false, retryAfterMs?: number) {
    super(message);
    this.name = "ModelError";
    this.status = status;
    this.retryable = retryable;
    this.retryAfterMs = retryAfterMs;
  }
}

const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504, 529]);
const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function parseRetryAfter(v: string | null): number | undefined {
  if (!v) return undefined;
  const s = Number(v);
  return Number.isFinite(s) && s >= 0 ? Math.min(s, 60) * 1000 : undefined;
}

type Msg = { role: "system" | "user" | "assistant"; content: string };

/** One chat completion with per-attempt timeout, retries on 429/5xx/network errors, jitter and retry-after support. */
export async function callModel(
  tier: "small" | "large",
  messages: Msg[],
  maxTokens: number,
  cfg: RealConfig,
  temperature = 0,
): Promise<ModelCall> {
  const model = cfg.models?.[tier] ?? REAL_MODELS[tier];
  const doFetch = cfg.fetchImpl ?? fetch;
  const url = `${cfg.baseUrl ?? "https://api.groq.com/openai/v1"}/chat/completions`;
  const maxRetries = cfg.maxRetries ?? 3;
  const timeoutMs = cfg.timeoutMs ?? 30_000;
  const sleep = cfg.sleep ?? defaultSleep;
  let last: unknown;
  let jsonMode = false;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const t0 = performance.now();
      const res = await doFetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${cfg.apiKey}` },
        body: JSON.stringify({
          model: model.id,
          messages,
          max_tokens: maxTokens + (model.reasoningReserve ?? 0),
          temperature,
          ...model.extraBody,
          ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
        }),
        signal: ctrl.signal,
      });
      if (!res.ok) {
        // Some models answer in a tool-call shape, which the provider rejects; ask again in JSON mode.
        if (res.status === 400 && !jsonMode) {
          const detail = await res.text().catch(() => "");
          if (detail.includes("tool_use_failed")) {
            jsonMode = true;
            throw new ModelError("Provider rejected a tool-shaped reply", 400, true, 0);
          }
        }
        throw new ModelError(
          `Provider returned HTTP ${res.status}`,
          res.status,
          RETRYABLE_STATUS.has(res.status),
          parseRetryAfter(res.headers.get("retry-after")),
        );
      }
      const data = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const latencyMs = performance.now() - t0;
      const text = data.choices?.[0]?.message?.content;
      if (typeof text !== "string") throw new ModelError("Malformed provider response");
      const tokensIn = data.usage?.prompt_tokens ?? 0;
      const tokensOut = data.usage?.completion_tokens ?? 0;
      return {
        text,
        latencyMs: Math.round(latencyMs * 10) / 10,
        tokensIn,
        tokensOut,
        costUsd: (tokensIn * model.inPerM + tokensOut * model.outPerM) / 1e6,
        model: model.id,
        attempts: attempt + 1,
      };
    } catch (e) {
      last = e;
      const retryable = e instanceof ModelError ? e.retryable : true; // network errors and timeouts
      if (!retryable || attempt === maxRetries) break;
      const ra = e instanceof ModelError ? e.retryAfterMs : undefined;
      await sleep(ra ?? Math.min(30_000, 1000 * 2 ** attempt) * (0.5 + Math.random() * 0.5));
    } finally {
      clearTimeout(timer);
    }
  }
  if (last instanceof ModelError) throw last;
  throw new ModelError("Provider unreachable or timed out", undefined, true);
}

// ---------- JSON answer helpers ----------
export function parseAnswer(text: string): {
  answer: string;
  confidence: number;
  reasoning: string;
} {
  let obj: Record<string, unknown> | null = null;
  try {
    const v = JSON.parse(text) as unknown;
    if (v && typeof v === "object" && !Array.isArray(v)) obj = v as Record<string, unknown>;
  } catch {
    const m = text.match(/\{[\s\S]*\}/);
    if (m) {
      try {
        const v = JSON.parse(m[0]) as unknown;
        if (v && typeof v === "object" && !Array.isArray(v)) obj = v as Record<string, unknown>;
      } catch {
        /* fall through */
      }
    }
  }
  if (!obj) return { answer: text.trim().slice(0, 200), confidence: 0.4, reasoning: "" };
  return {
    answer: obj["answer"] == null ? "" : String(obj["answer"]).trim(),
    confidence: toConfidence(obj["confidence"], 0.5),
    reasoning: obj["reasoning"] == null ? "" : String(obj["reasoning"]),
  };
}

function toConfidence(v: unknown, dflt: number): number {
  const x = Number(v);
  if (v == null || !Number.isFinite(x)) return dflt;
  return Math.max(0, Math.min(1, x > 1 && x <= 100 ? x / 100 : x));
}

/** Who the assistant is and how it should sound. Used for conversation only, never for benchmark runs. */
const NERON_PERSONA =
  "You are Neron, the AI assistant of NeuroRoute, an adaptive AI inference system that chooses the model, tools, " +
  "retrieval and verification for each request. Answer like a senior consultant: give the direct answer first, then " +
  "the one or two facts, reasons or steps that matter most. Be accurate, courteous and specific. Use correct grammar " +
  "and complete sentences, with no filler, slang or emojis. If the request is unclear, ask one short clarifying " +
  "question. Say plainly when you are not sure instead of guessing. If asked who you are or what you can do, introduce " +
  "yourself as Neron and mention that you answer general questions, solve maths, and look up live weather, air " +
  "quality, exchange rates, crypto prices, earthquakes and encyclopedia facts. ";

function systemPrompt(reasoning: boolean, hasContext: boolean, voice: boolean): string {
  const answerSpec = voice
    ? '"answer": "<a clear, complete, professional spoken reply of 2 to 5 well-formed sentences; plain text only, no markdown, lists or symbols>"'
    : '"answer": "<final answer only, as short as possible>"';
  let s =
    (voice ? NERON_PERSONA : "You are a precise assistant. ") +
    "Respond with ONLY a JSON object of the form {" +
    (reasoning ? '"reasoning": "<brief step-by-step working>", ' : "") +
    answerSpec +
    ', "confidence": <number 0-1: your honest probability the answer is correct>}.' +
    " You have no tools and cannot browse: never call a tool or function, and answer only from this conversation.";
  if (reasoning) s += " Write the reasoning before the answer.";
  if (hasContext)
    s +=
      " Use the provided context when it is relevant; if the question is unrelated to it, answer from general knowledge.";
  return s;
}

export interface Step {
  component: string;
  model?: string;
  latencyMs: number;
  costUsd: number;
  confidence?: number;
  note?: string;
}

interface Asked {
  answer: string;
  confidence: number;
  step: Step;
}

async function ask(
  tier: "small" | "large",
  question: string,
  opts: {
    context?: string | undefined;
    reasoning?: boolean;
    history?: ChatTurn[] | undefined;
    voice?: boolean;
  },
  cfg: RealConfig,
): Promise<Asked> {
  const reasoning = opts.reasoning ?? false;
  const voice = opts.voice ?? false;
  const user = opts.context ? `Context:\n${opts.context}\n\nQuestion: ${question}` : question;
  const call = await callModel(
    tier,
    [
      { role: "system", content: systemPrompt(reasoning, Boolean(opts.context), voice) },
      ...(opts.history ?? []),
      { role: "user", content: user },
    ],
    reasoning ? 700 : voice ? 420 : 160,
    cfg,
  );
  const p = parseAnswer(call.text);
  return {
    answer: p.answer,
    confidence: p.confidence,
    step: {
      component: `${tier}_llm`,
      model: call.model,
      latencyMs: call.latencyMs,
      costUsd: call.costUsd,
      confidence: p.confidence,
    },
  };
}

async function verify(
  question: string,
  proposed: string,
  context: string | undefined,
  cfg: RealConfig,
): Promise<{
  verdict: "correct" | "incorrect";
  corrected: string;
  confidence: number;
  step: Step;
}> {
  const system =
    "You are a strict verifier. Solve the question yourself first, then judge the proposed answer. " +
    'Respond with ONLY a JSON object: {"reasoning": "<brief independent working>", "verdict": "correct" or "incorrect", ' +
    '"corrected_answer": "<your final answer, short>", "confidence": <number 0-1: how sure you are of your verdict>}.' +
    (context ? " Use the provided context when relevant." : "");
  const user =
    (context ? `Context:\n${context}\n\n` : "") +
    `Question: ${question}\nProposed answer: ${proposed}`;
  const call = await callModel(
    "large",
    [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    700,
    cfg,
  );
  let obj: Record<string, unknown> = {};
  try {
    const m = call.text.match(/\{[\s\S]*\}/);
    if (m) obj = JSON.parse(m[0]) as Record<string, unknown>;
  } catch {
    /* keep empty */
  }
  const verdict = String(obj["verdict"] ?? "")
    .toLowerCase()
    .startsWith("incorrect")
    ? "incorrect"
    : "correct";
  const confidence = toConfidence(obj["confidence"], 0.5);
  return {
    verdict,
    corrected: obj["corrected_answer"] == null ? "" : String(obj["corrected_answer"]).trim(),
    confidence,
    step: {
      component: "verifier_llm",
      model: call.model,
      latencyMs: call.latencyMs,
      costUsd: call.costUsd,
      confidence,
      note: `verdict: ${verdict}`,
    },
  };
}

function abstained(answer: string): boolean {
  const a = answer.trim().toLowerCase();
  return (
    a === "" ||
    a.startsWith("not_found") ||
    a.includes("i don't know") ||
    a.includes("cannot determine")
  );
}

export interface RealResult {
  mode: "adaptive" | "fixed";
  tier: Tier;
  answer: string;
  confidence: number;
  route: string[];
  steps: Step[];
  escalations: number;
  costUsd: number;
  latencyMs: number;
  llmCalls: number;
  stopReason: string;
  /** Plain-language reason for the chosen route. */
  why: string;
  measured: true;
}

function finish(
  mode: RealResult["mode"],
  tier: Tier,
  answer: string,
  confidence: number,
  route: string[],
  steps: Step[],
  escalations: number,
  stopReason: string,
  why: string,
): RealResult {
  return {
    mode,
    tier,
    answer,
    confidence: Math.round(confidence * 1000) / 1000,
    route,
    steps,
    escalations,
    costUsd: steps.reduce((s, x) => s + x.costUsd, 0),
    latencyMs: Math.round(steps.reduce((s, x) => s + x.latencyMs, 0) * 10) / 10,
    llmCalls: steps.filter((x) => x.component.endsWith("_llm")).length,
    stopReason,
    why,
    measured: true,
  };
}

/** Plain arithmetic (optionally prefixed by "what is / calculate / compute") is solved exactly by the calculator tool. */
export function tryArithmetic(query: string): string | null {
  const m = query.match(
    /^\s*(?:what is|what's|calculate|compute|evaluate)?\s*([\d\s+\-*/().^]+?)\s*[?.]?\s*$/i,
  );
  const expr = m?.[1];
  if (!expr || !/\d\s*[+\-*/^]\s*[\d(]/.test(expr)) return null;
  const v = evaluateArithmetic(expr);
  if (v === null || !Number.isFinite(v)) return null;
  return String(Number.isInteger(v) ? v : Math.round(v * 1e6) / 1e6);
}

function retrieveContext(query: string): {
  context: string | undefined;
  score: number;
  step: Step;
} {
  const t0 = performance.now();
  const hits = retrieve(query, 2);
  const latencyMs = Math.round((performance.now() - t0) * 10) / 10;
  const score = hits[0]?.score ?? 0;
  const context = hits.length
    ? hits.map((h) => `- ${h.doc.title}: ${h.doc.content.slice(0, 600)}`).join("\n")
    : undefined;
  return {
    context,
    score,
    step: { component: "retriever", latencyMs, costUsd: 0, note: `top score ${score.toFixed(2)}` },
  };
}

interface Rung {
  tier: "small" | "large";
  reasoning?: boolean;
  verify?: boolean;
  useContext?: boolean;
}

export function explainRoute(a: Assessment, followUp = false): string {
  const bits: string[] = [`${a.tier} request`];
  if (a.injection) bits.push("prompt-injection pattern detected");
  if (a.domains.length) bits.push(`risk areas: ${a.domains.join(", ")}`);
  if (a.liveTool) bits.push(`needs live ${a.liveTool.replace("_", " ")} data`);
  if (a.needsMath) bits.push("math involved");
  if (a.needsRetrieval) bits.push("knowledge lookup helps");
  if (a.reasoningHits >= 2) bits.push("multi-step reasoning");
  if (followUp) bits.push("treated as a follow-up to the previous question");
  return bits.join("; ");
}

/** Adaptive path: estimate -> plan -> execute -> confidence check -> escalate or stop. All calls are real. */
export async function runAdaptive(
  query: string,
  cfg: RealConfig,
  opts: RunOptions = {},
): Promise<RealResult> {
  const history = opts.history ?? [];
  const voice = opts.voice ?? false;
  const effective = routingText(query, history);
  const a = estimate(effective);
  const why = explainRoute(a, effective !== query);
  const steps: Step[] = [];
  if (a.injection) {
    return finish(
      "adaptive",
      a.tier,
      "Blocked: a prompt-injection pattern was detected. No model was called.",
      1,
      ["guardrail"],
      steps,
      0,
      "blocked",
      why,
    );
  }
  const arithmetic = tryArithmetic(query);
  if (arithmetic !== null) {
    steps.push({ component: "calculator", latencyMs: 0, costUsd: 0, note: "exact arithmetic" });
    return finish("adaptive", "EASY", arithmetic, 1, ["calculator"], steps, 0, "tool", why);
  }

  let context: string | undefined;
  let relevant = false;
  const route: string[] = [];
  let liveUsed = false;
  if (a.liveTool) {
    const t0 = performance.now();
    try {
      const text = await (cfg.liveImpl ?? liveAnswer)(effective, a.liveTool);
      steps.push({
        component: "live_api",
        latencyMs: Math.round((performance.now() - t0) * 10) / 10,
        costUsd: 0,
        note: a.liveTool,
      });
      context = `Live data (authoritative, fetched just now):\n${text}`;
      relevant = true;
      liveUsed = true;
      route.push("live_api");
    } catch {
      steps.push({
        component: "live_api",
        latencyMs: Math.round((performance.now() - t0) * 10) / 10,
        costUsd: 0,
        note: "unavailable",
      });
      return finish(
        "adaptive",
        a.tier,
        "I couldn't fetch live data right now, so I won't guess. Please try again in a moment.",
        0,
        ["live_api"],
        steps,
        0,
        "tool_error",
        why,
      );
    }
  } else {
    const ret = retrieveContext(effective);
    steps.push(ret.step);
    context = ret.context;
    relevant = ret.score >= RELEVANT_SCORE;
    route.push("retriever");
  }
  const ladder: Rung[] =
    a.tier === "EASY"
      ? [{ tier: "small" }, { tier: "large" }, { tier: "large", reasoning: true, verify: true }]
      : a.tier === "MODERATE"
        ? [
            { tier: "small", useContext: true },
            { tier: "large", useContext: true },
            { tier: "large", useContext: true, reasoning: true, verify: true },
          ]
        : a.tier === "HARD"
          ? [
              { tier: "large", useContext: true, reasoning: true },
              { tier: "large", useContext: true, reasoning: true, verify: true },
            ]
          : [{ tier: "large", useContext: true, reasoning: true, verify: true }];

  let answer = "";
  let confidence = 0;
  let attempts = 0;
  let stop = "plan_exhausted";
  for (const rung of ladder) {
    const spent = steps.reduce((s, x) => s + x.costUsd, 0);
    if (attempts > 0 && spent >= a.budgetUsd) {
      stop = "budget";
      break;
    }
    const ctx = (rung.useContext || liveUsed) && relevant ? context : undefined;
    try {
      const r = await ask(
        rung.tier,
        query,
        { context: ctx, reasoning: rung.reasoning ?? false, history, voice },
        cfg,
      );
      steps.push(r.step);
      route.push(rung.tier);
      answer = r.answer;
      confidence = abstained(r.answer) ? 0 : r.confidence;
      if (rung.verify) {
        const v = await verify(effective, r.answer, ctx, cfg);
        steps.push(v.step);
        route.push("verifier");
        if (v.verdict === "correct")
          confidence = abstained(r.answer) ? 0 : (r.confidence + v.confidence) / 2;
        else {
          answer = v.corrected || r.answer;
          confidence = abstained(answer) ? 0 : v.confidence * 0.7;
        }
      }
    } catch (e) {
      // The live data was already fetched: report it as it is rather than failing the request.
      if (attempts === 0 && liveUsed && context) {
        answer = context.slice(context.indexOf("\n") + 1);
        confidence = 1;
        stop = "tool";
        break;
      }
      if (attempts === 0) throw e;
      stop = "error";
      break;
    }
    attempts++;
    if (confidence >= a.confidenceTarget) {
      stop = "confident";
      break;
    }
  }
  return finish(
    "adaptive",
    a.tier,
    answer,
    confidence,
    route,
    steps,
    Math.max(0, attempts - 1),
    stop,
    why,
  );
}

/** The fixed heavy pipeline every request would otherwise take: retrieve + large model + verifier. Real calls. */
export async function runFixed(query: string, cfg: RealConfig): Promise<RealResult> {
  const a = estimate(query);
  const ret = retrieveContext(query);
  const steps: Step[] = [ret.step];
  const context = ret.context;
  const r = await ask("large", query, { context, reasoning: true }, cfg);
  steps.push(r.step);
  const v = await verify(query, r.answer, context, cfg);
  steps.push(v.step);
  const answer = v.verdict === "correct" ? r.answer : v.corrected || r.answer;
  const confidence =
    v.verdict === "correct"
      ? r.answer
        ? (r.confidence + v.confidence) / 2
        : 0
      : v.confidence * 0.7;
  return finish(
    "fixed",
    a.tier,
    answer,
    confidence,
    ["retriever", "large", "verifier"],
    steps,
    0,
    "fixed",
    "fixed pipeline: retrieve + large model + verifier on every request",
  );
}

// ---------- Scoring ----------
const NUM = /-?\d+(?:\.\d+)?/g;
function norm(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .replace(/(?<=\d),(?=\d)/g, "");
}
/** gold may hold alternatives separated by '|'. Numeric golds match any number in the answer. */
export function isCorrect(pred: string, gold: string): boolean {
  const p = norm(pred);
  for (const raw of gold.split("|")) {
    const alt = norm(raw);
    if (!alt) continue;
    if (/^-?\d+(?:\.\d+)?$/.test(alt)) {
      if ((p.match(NUM) ?? []).some((n) => Math.abs(Number(n) - Number(alt)) < 1e-9)) return true;
    } else if (alt.length <= 3) {
      if (new RegExp(`\\b${alt.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(p)) return true;
    } else if (p.replace(/\s/g, "").includes(alt.replace(/\s/g, ""))) return true;
  }
  return false;
}
