/** POST /api/route : runs the REAL adaptive pipeline (and optionally the fixed baseline) against Groq.
 *  The API key stays on the server; input is scanned, size-limited and rate-limited. */
import { RateLimiter, scanInput } from "./neuroroute/security";
import { sanitizeHistory } from "./neuroroute/conversation";
import {
  REAL_MODELS,
  runAdaptive,
  runFixed,
  type RealConfig,
  type RealResult,
} from "./neuroroute/real";
import { SpendGuard, TtlCache, UsageTracker } from "./neuroroute/usage";

const MAX_BODY_BYTES = 16 * 1024;
const perClient = new Map<string, RateLimiter>();
let globalLimiter = new RateLimiter(30, 0.5);

const cache = new TtlCache<RealResult>();
const usage = new UsageTracker();
let guard: SpendGuard | null = null;
const CACHEABLE_STOPS = new Set(["confident", "tool", "plan_exhausted"]);

export function resetRateLimiters() {
  perClient.clear();
  globalLimiter = new RateLimiter(30, 0.5);
}
/** Test helper: also clears the cache, spend guard and usage counters. */
export function resetState() {
  resetRateLimiters();
  cache.clear();
  guard = null;
  Object.assign(usage, new UsageTracker());
}

function readEnvValue(env: unknown, name: string): string | undefined {
  const v = (env as Record<string, unknown> | null | undefined)?.[name];
  if (typeof v === "string" && v) return v;
  const proc = (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } })
    .process;
  return proc?.env?.[name] || undefined;
}

function spendGuard(env: unknown): SpendGuard {
  const cap = Number(readEnvValue(env, "DAILY_BUDGET_USD"));
  const capUsd = Number.isFinite(cap) && cap > 0 ? cap : 1;
  if (!guard || guard.capUsd !== capUsd) guard = new SpendGuard(capUsd);
  return guard;
}

/** A cached answer costs nothing and takes no model time; the original cost is recorded as the saving. */
function asCacheHit(r: RealResult, ageMs: number): RealResult {
  return {
    ...r,
    route: ["cache"],
    steps: [
      {
        component: "cache",
        latencyMs: 0,
        costUsd: 0,
        note: `saved $${r.costUsd.toFixed(6)} (cached ${Math.round(ageMs / 1000)}s ago)`,
      },
    ],
    costUsd: 0,
    latencyMs: 0,
    llmCalls: 0,
    escalations: 0,
    stopReason: "cache_hit",
    why: `${r.why}; answered from cache`,
  };
}

export function handleStatsRequest(env?: unknown): Response {
  const g = spendGuard(env);
  return json({ ...usage.snapshot(), budget: { capUsd: g.capUsd, spentUsd: g.spentUsd } });
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...headers },
  });
}

function resolveProvider(env: unknown): {
  provider: "groq" | "gemini" | "openrouter";
  apiKey: string;
  baseUrl: string;
  models: typeof REAL_MODELS;
} | null {
  const groqKey = readEnvValue(env, "GROQ_API_KEY");
  if (groqKey) {
    return {
      provider: "groq",
      apiKey: groqKey,
      baseUrl: readEnvValue(env, "GROQ_BASE_URL") ?? "https://api.groq.com/openai/v1",
      models: REAL_MODELS,
    };
  }
  const geminiKey = readEnvValue(env, "GEMINI_API_KEY");
  if (geminiKey) {
    return {
      provider: "gemini",
      apiKey: geminiKey,
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      models: {
        small: { id: "gemini-2.5-flash-lite", inPerM: 0.1, outPerM: 0.4 },
        large: { id: "gemini-2.5-flash", inPerM: 0.3, outPerM: 2.5 },
      },
    };
  }
  const openRouterKey = readEnvValue(env, "OPENROUTER_API_KEY");
  if (openRouterKey) {
    return {
      provider: "openrouter",
      apiKey: openRouterKey,
      baseUrl: "https://openrouter.ai/api/v1",
      models: {
        small: { id: "meta-llama/llama-3.1-8b-instruct:free", inPerM: 0, outPerM: 0 },
        large: { id: "meta-llama/llama-3.3-70b-instruct:free", inPerM: 0, outPerM: 0 },
      },
    };
  }
  return null;
}

function clientId(request: Request): string {
  const h = request.headers;
  return (
    h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anonymous"
  );
}

export async function handleRealRequest(request: Request, env?: unknown): Promise<Response> {
  const resolved = resolveProvider(env);
  if (request.method === "GET") {
    return json({
      configured: Boolean(resolved),
      provider: resolved?.provider ?? null,
      models: resolved
        ? { small: resolved.models.small.id, large: resolved.models.large.id }
        : { small: REAL_MODELS.small.id, large: REAL_MODELS.large.id },
    });
  }
  if (request.method !== "POST")
    return json({ error: "Method not allowed" }, 405, { allow: "GET, POST" });
  if (!resolved)
    return json(
      {
        error:
          "Real-model mode is not configured on this server (set GROQ_API_KEY, GEMINI_API_KEY, or OPENROUTER_API_KEY).",
      },
      503,
    );

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return json({ error: "Request too large" }, 413);
  let body: { query?: unknown; mode?: unknown; history?: unknown; voice?: unknown };
  try {
    body = JSON.parse(raw) as {
      query?: unknown;
      mode?: unknown;
      history?: unknown;
      voice?: unknown;
    };
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }
  if (typeof body.query !== "string" || !body.query.trim())
    return json({ error: "query must be a non-empty string" }, 400);
  const mode = body.mode === "adaptive" || body.mode === "fixed" ? body.mode : "both";

  const scan = scanInput(body.query);
  if (scan.blocked) return json({ error: scan.reason ?? "Request blocked" }, 400);

  const hist = sanitizeHistory(body.history);
  if (hist.error) return json({ error: hist.error }, 400);

  if (perClient.size > 500) perClient.clear();
  let limiter = perClient.get(clientId(request));
  if (!limiter) {
    limiter = new RateLimiter(6, 0.2);
    perClient.set(clientId(request), limiter);
  }
  if (!limiter.take() || !globalLimiter.take())
    return json({ error: "Rate limit exceeded. Try again shortly." }, 429, { "retry-after": "10" });

  const spend = spendGuard(env);
  if (!spend.canSpend())
    return json({ error: "Daily spend cap reached. Please try again tomorrow." }, 503);

  const cacheKey =
    mode === "adaptive" && hist.history.length === 0
      ? JSON.stringify([scan.clean.trim().toLowerCase(), body.voice === true])
      : null;
  if (cacheKey) {
    const hit = cache.get(cacheKey);
    if (hit) {
      const cached = asCacheHit(hit.value, hit.ageMs);
      usage.record(cached, true);
      return json({
        measured: true,
        cached: true,
        provider: resolved.provider,
        models: { small: resolved.models.small.id, large: resolved.models.large.id },
        adaptive: cached,
        fixed: null,
        redactions: scan.findings,
        truncated: scan.truncated,
      });
    }
  }

  const cfg: RealConfig = {
    apiKey: resolved.apiKey,
    baseUrl: resolved.baseUrl,
    models: resolved.models,
  };
  try {
    const [adaptive, fixed] = await Promise.all([
      mode === "fixed"
        ? Promise.resolve(null)
        : runAdaptive(scan.clean, cfg, { history: hist.history, voice: body.voice === true }),
      mode === "adaptive" ? Promise.resolve(null) : runFixed(scan.clean, cfg),
    ]);
    if (adaptive) {
      spend.add(adaptive.costUsd);
      usage.record(adaptive, false);
      if (
        cacheKey &&
        CACHEABLE_STOPS.has(adaptive.stopReason) &&
        adaptive.confidence >= 0.5 &&
        !adaptive.route.includes("live_api")
      )
        cache.set(cacheKey, adaptive);
    }
    if (fixed) spend.add(fixed.costUsd);
    return json({
      measured: true,
      cached: false,
      provider: resolved.provider,
      models: { small: resolved.models.small.id, large: resolved.models.large.id },
      adaptive,
      fixed,
      redactions: scan.findings,
      truncated: scan.truncated,
    });
  } catch (e) {
    console.error("real route failed", e instanceof Error ? e.message : "unknown error");
    // Not 502/504: the hosting proxy swaps those for its own HTML page, which the app cannot read.
    return json({ error: "The model provider failed or timed out. Please try again." }, 503);
  }
}
