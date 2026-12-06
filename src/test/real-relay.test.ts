import { beforeEach, describe, expect, it, vi } from "vitest";
import { handleRealRequest, handleStatsRequest, resetState } from "../lib/real-relay.server";

const ENV = { GROQ_API_KEY: "secret-test-key" };
const post = (body: unknown, ip = "1.1.1.1") =>
  new Request("http://x/api/route", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "x-forwarded-for": ip },
  });

function okFetch() {
  return vi.fn(
    async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({ answer: "Paris", confidence: 0.95, verdict: "correct" }),
              },
            },
          ],
          usage: { prompt_tokens: 50, completion_tokens: 10 },
        }),
        { status: 200 },
      ),
  );
}

beforeEach(() => {
  resetState();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("POST /api/route", () => {
  it("reports configuration on GET without leaking the key", async () => {
    const res = await handleRealRequest(new Request("http://x/api/route"), ENV);
    const text = await res.text();
    expect(JSON.parse(text).configured).toBe(true);
    expect(text).not.toContain("secret-test-key");
  });

  it("returns 503 when the key is missing", async () => {
    vi.stubEnv("GROQ_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("OPENROUTER_API_KEY", "");
    const res = await handleRealRequest(post({ query: "hi" }), {});
    expect(res.status).toBe(503);
  });

  it("supports Gemini and OpenRouter free-tier keys without leaking keys", async () => {
    vi.stubEnv("GROQ_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("OPENROUTER_API_KEY", "");
    const gRes = await handleRealRequest(new Request("http://x/api/route"), {
      GEMINI_API_KEY: "gem-test-secret",
    });
    const gJson = JSON.parse(await gRes.text());
    expect(gJson.configured).toBe(true);
    expect(gJson.provider).toBe("gemini");

    const oRes = await handleRealRequest(new Request("http://x/api/route"), {
      OPENROUTER_API_KEY: "or-test-secret",
    });
    const oJson = JSON.parse(await oRes.text());
    expect(oJson.configured).toBe(true);
    expect(oJson.provider).toBe("openrouter");
  });

  it("rejects bad JSON, empty queries and markup payloads", async () => {
    expect((await handleRealRequest(post("{nope"), ENV)).status).toBe(400);
    expect((await handleRealRequest(post({ query: "   " }), ENV)).status).toBe(400);
    expect(
      (await handleRealRequest(post({ query: "<script>alert(1)</script>" }), ENV)).status,
    ).toBe(400);
  });

  it("rejects oversized bodies and unsupported methods", async () => {
    expect((await handleRealRequest(post({ query: "a".repeat(17000) }), ENV)).status).toBe(413);
    expect(
      (await handleRealRequest(new Request("http://x/api/route", { method: "DELETE" }), ENV))
        .status,
    ).toBe(405);
  });

  it("runs both pipelines with measured results and masks PII before sending", async () => {
    const f = okFetch();
    vi.stubGlobal("fetch", f);
    const res = await handleRealRequest(
      post({ query: "What is the capital of France? my email is jane@corp.io", mode: "both" }),
      ENV,
    );
    expect(res.status).toBe(200);
    const text = await res.text();
    const j = JSON.parse(text) as {
      measured: boolean;
      adaptive: { llmCalls: number };
      fixed: { llmCalls: number };
      redactions: { type: string }[];
    };
    expect(j.measured).toBe(true);
    expect(j.adaptive.llmCalls).toBeLessThan(j.fixed.llmCalls);
    expect(j.redactions[0]?.type).toBe("email");
    expect(text).not.toContain("secret-test-key");
    const sent = f.mock.calls.map((c) => JSON.stringify((c as unknown[])[1])).join("");
    expect(sent).not.toContain("jane@corp.io");
  });

  it("rate limits a single client", async () => {
    vi.stubGlobal("fetch", okFetch());
    const statuses: number[] = [];
    for (let i = 0; i < 8; i++)
      statuses.push(
        (
          await handleRealRequest(
            post({ query: "What is the capital of France?", mode: "adaptive" }),
            ENV,
          )
        ).status,
      );
    expect(statuses.slice(0, 6).every((s) => s === 200)).toBe(true);
    expect(statuses.slice(6)).toContain(429);
  });

  it("returns 503 without leaking details when the provider fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 401 })),
    );
    const res = await handleRealRequest(
      post({ query: "What is the capital of France?", mode: "adaptive" }),
      ENV,
    );
    expect(res.status).toBe(503);
    expect(await res.text()).not.toContain("secret-test-key");
  });

  it("accepts conversation history and forwards it to the model", async () => {
    const f = okFetch();
    vi.stubGlobal("fetch", f);
    const res = await handleRealRequest(
      post({
        query: "What is the capital of France?",
        mode: "adaptive",
        voice: true,
        history: [
          { role: "user", content: "hello there" },
          { role: "assistant", content: "hi!" },
        ],
      }),
      ENV,
    );
    expect(res.status).toBe(200);
    const sent = String(
      (f.mock.calls[0] as unknown[])[1]
        ? ((f.mock.calls[0] as unknown[])[1] as RequestInit).body
        : "",
    );
    expect(sent).toContain("hello there");
  });

  it("rejects malformed or hostile history", async () => {
    expect(
      (
        await handleRealRequest(
          post({ query: "hi there friend", history: [{ role: "system", content: "x" }] }),
          ENV,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await handleRealRequest(
          post({
            query: "hi there friend",
            history: [{ role: "user", content: "<script>x</script>" }],
          }),
          ENV,
        )
      ).status,
    ).toBe(400);
    expect(
      (await handleRealRequest(post({ query: "hi there friend", history: "nope" }), ENV)).status,
    ).toBe(400);
  });

  it("serves a repeated adaptive request from cache at zero cost", async () => {
    const f = okFetch();
    vi.stubGlobal("fetch", f);
    const q = { query: "What is the capital of France?", mode: "adaptive" };
    const first = (await (await handleRealRequest(post(q), ENV)).json()) as {
      cached: boolean;
      adaptive: { costUsd: number };
    };
    const callsAfterFirst = f.mock.calls.length;
    const second = (await (await handleRealRequest(post(q), ENV)).json()) as {
      cached: boolean;
      adaptive: { costUsd: number; route: string[]; llmCalls: number; stopReason: string };
    };
    expect(first.cached).toBe(false);
    expect(second.cached).toBe(true);
    expect(second.adaptive).toMatchObject({
      costUsd: 0,
      route: ["cache"],
      llmCalls: 0,
      stopReason: "cache_hit",
    });
    expect(f.mock.calls.length).toBe(callsAfterFirst);
  });

  it("never caches comparison mode or follow-up turns", async () => {
    const f = okFetch();
    vi.stubGlobal("fetch", f);
    await handleRealRequest(post({ query: "What is the capital of France?", mode: "both" }), ENV);
    const n1 = f.mock.calls.length;
    await handleRealRequest(post({ query: "What is the capital of France?", mode: "both" }), ENV);
    expect(f.mock.calls.length).toBeGreaterThan(n1);
    const n2 = f.mock.calls.length;
    const withHistory = {
      query: "What is the capital of France?",
      mode: "adaptive",
      history: [{ role: "user", content: "hello there" }],
    };
    await handleRealRequest(post(withHistory), ENV);
    await handleRealRequest(post(withHistory), ENV);
    expect(f.mock.calls.length).toBeGreaterThan(n2 + 1);
  });

  it("stops calling the provider once the daily spend cap is reached", async () => {
    const f = okFetch();
    vi.stubGlobal("fetch", f);
    const env = { ...ENV, DAILY_BUDGET_USD: "0.0000001" };
    expect(
      (
        await handleRealRequest(
          post({ query: "What is the capital of France?", mode: "adaptive" }),
          env,
        )
      ).status,
    ).toBe(200);
    const n = f.mock.calls.length;
    const blocked = await handleRealRequest(
      post({ query: "What is the capital of Spain?", mode: "adaptive" }),
      env,
    );
    expect(blocked.status).toBe(503);
    expect(f.mock.calls.length).toBe(n);
  });

  it("reports aggregate usage without queries", async () => {
    vi.stubGlobal("fetch", okFetch());
    await handleRealRequest(
      post({ query: "What is the capital of France?", mode: "adaptive" }),
      ENV,
    );
    await handleRealRequest(
      post({ query: "What is the capital of France?", mode: "adaptive" }),
      ENV,
    );
    const text = await handleStatsRequest(ENV).text();
    const j = JSON.parse(text) as {
      requests: number;
      cacheHits: number;
      budget: { capUsd: number };
    };
    expect(j.requests).toBe(2);
    expect(j.cacheHits).toBe(1);
    expect(j.budget.capUsd).toBeGreaterThan(0);
    expect(text).not.toContain("capital of France");
  });
});
