# NeuroRoute — Self-Optimizing Adaptive AI Inference

🔗 **Live Website:** [https://neuroroute07.netlify.app](https://neuroroute07.netlify.app)

SNH'26 · AI track · problem SNH-AI-02

## Problem

Fixed pipelines (Input → one heavy model → Output) waste compute on easy requests and under-serve hard, high-risk ones.

## Why it matters

Every AI feature has a running cost that grows with usage, and most products send every request, easy or hard, through the same large model. At the other extreme, a cheap model answering a medical, legal or financial question can cause real harm. NeuroRoute decides, per request, how much compute and how much checking that request deserves.

## What is different

LLM routers that pick a model by cost and quality already exist. NeuroRoute differs in four ways:

1. It plans a whole path per request (cache, retrieval, tools, verification), not just a model.
2. Risk is a routing signal: medical, legal, financial and security requests go to verification.
3. Safety runs before any provider call: personal data is masked and injection attempts are blocked.
4. It proves itself: held-out routing tests and a real-model benchmark with measured cost, latency and accuracy, plus an Impact page that turns those numbers into savings for your own traffic volume.

## Target users

AI platform / MLOps teams, SaaS products serving many varied queries, and regulated domains (health, finance, legal) that need verification before answering.

## Solution

Every request designs its own pathway:

```mermaid
flowchart LR
  A[Input] --> B[Semantic Cache]
  B --> C[Complexity Estimator]
  C --> D[Model / Tool Graph]
  D --> E[Execution]
  E --> F{Confidence Check}
  F -->|below target| G[Escalate up the ladder]
  G --> E
  F -->|meets target or budget hit| H[Answer + trace]
```

Tiers: small model (~120 ms), RAG + medium model (~600 ms), multiple models + verification (~2.5 s).

## Key features

- Dynamic model/tool graph (vision, audio, document, RAG, symbolic math, code analysis, live APIs, verifiers)
- Confidence scoring with automatic escalation up a 3-model ladder
- **Copilot** (floating panel on every page): talk or type; free browser speech-to-text and text-to-speech, answers from the adaptive router on free-tier Groq models, conversation memory (last 8 turns), hands-free Conversation mode, live data tools (weather, exchange rates, Wikipedia) so it never guesses real-time facts, a "Why this route" line, per-reply latency/cost and a session meter, chat export
- **Self-optimizing policy** (`optimizer.ts`): thumbs up/down on playground results calibrates each tier's confidence target within safe bounds (stored in the browser, resettable)
- **Real-world scenario playbooks** (`scenarios.ts`): eight one-click cases (healthcare triage with PII masking, FinOps, DevSecOps, logistics, legal and risk, disaster response, ML platform); each card shows the tier, time budget and confidence target the router plans
- **Custom knowledge documents:** uploaded documents can be retrieved from alongside the built-in knowledge base
- Live tools: weather, air quality, exchange rates, crypto prices, Wikipedia
- **Real response cache:** a repeated adaptive request is answered from cache at zero cost (never used for comparison runs or follow-up turns)
- **Daily spend cap** (`DAILY_BUDGET_USD`, default 1): the server stops calling the provider once the day's cost reaches the cap, which protects your API key
- **Live usage panel** on `/impact` (`GET /api/stats`): requests, cache hit rate, latency, escalation rate, tier mix and budget used. Only counts are kept, never questions or answers
- Copilot opens with Ctrl+K
- Impact page (`/impact`): projects monthly/annual savings from the measured benchmark for any traffic volume, with a quality check
- Quality strictness slider in the Playground (shifts confidence targets live)
- Semantic cache, cost/latency tracking, side-by-side fixed-pipeline comparison
- File attachments (.txt .md .json .csv .py .js .pdf) and browser voice input/readout
- Security: PII and secret redaction (emails, phones, SSNs, API keys, JWTs, private keys), injection/payload blocking, rate limiting, hardened HTTP security headers (CSP, frame and content-type protections)
- Interactive 3D visualisations (React Three Fiber), downloadable PDF/text/JSON reports

## Technical implementation

- `src/lib/neuroroute/engine.ts` — pure TypeScript router (estimator, planner, confidence, escalation, benchmark)
- `src/lib/neuroroute/security.ts`, `documents.ts`, `knowledge.ts`, `src/lib/live-apis.ts`
- `src/lib/neuroroute/heldout.ts` — unseen-query evaluation sets (see Evaluation)
- `src/lib/neuroroute/real.ts`, `src/lib/real-relay.server.ts`, `src/routes/real.tsx`, `scripts/real-benchmark.ts` — real-model path (Groq) with retries, timeouts, rate limiting and a measured benchmark
- Tests: `bunx vitest run` (105 tests in `src/test/`)

## Run it

```bash
bun install        # or: npm install --legacy-peer-deps
bun run dev        # http://localhost:3000 (landing, /playground, /security, /live)
bunx vitest run    # tests
bun run build      # production build

# Real-model mode (optional, free key from console.groq.com)
cp .env.example .env   # add GROQ_API_KEY, then restart dev server; open /real
bun run bench:real     # measured benchmark -> docs/real-benchmark.md and the /real page
```

## Deploy to Netlify

- **Live Deployment:** [https://neuroroute07.netlify.app](https://neuroroute07.netlify.app)

`netlify.toml` sets `NITRO_PRESET=netlify`, `NODE_VERSION=22` and `publish = "dist"` (verified: with this preset the client files and `_headers` are written to `dist/` and the server function to `.netlify/functions-internal`). `.npmrc` sets `legacy-peer-deps=true`. Push the full folder tree (`src/`, `scripts/`, `public/`, `data/`, `docs/`) to `main`, then set `GROQ_API_KEY` (and optionally `DAILY_BUDGET_USD`) under Site settings → Environment variables. After deploying, open `/api/route`: it should report `"configured": true`.

Limits on Netlify: the optional `/live` voice page needs a WebSocket-capable runtime (Cloudflare Workers or the local dev server) and returns 503 on Netlify. The Copilot's voice uses the browser's speech tools and works on every host. In-memory cache, spend counter and stats are per function instance.

## Honest scope (what is real and what is simulated)

- **Simulated (`/playground`, landing-page benchmark):** the three tiers ("Neuro-Mini 1.5B / Mid 8B / Pro 70B"), their answers, latencies, costs and confidence values are deterministic constants and formulas in `engine.ts`. No hosted LLM is called there, and its latency/cost gains are arithmetic over those constants.
- **Real and measured (`/real`, `bun run bench:real`):** the same request runs through the adaptive router and a fixed heavy pipeline (retrieve + large model + verifier) on hosted Llama models via Groq. Latency is wall-clock, cost is computed from returned token counts, accuracy is scored against gold answers. The API key stays on the server.
- **Always real:** routing decisions, complexity estimation, calculator and symbolic math tools, document parsing and retrieval, live public APIs, browser voice input, security filters, reports.
- **Copilot local mode (no Groq key):** there is no language model. It uses live data tools and the built-in knowledge base, and for anything else it says so instead of inventing an answer; the panel shows a "Local mode" notice.
- **Copilot with a Groq key:** answers come from the real-model path (measured latency/cost). Speech input and output use the browser's built-in Web Speech API, which is free; in Chrome and Edge, recognition sends audio to the browser vendor's speech service. English only (risk detection is English-keyword based, so other languages are not enabled). It listens again after speaking but does not support barge-in (interrupting mid-sentence).
- **`/live` voice page:** uses hosted models through the Lovable AI gateway as a conversational front-end; it calls the local simulation as a tool, so any cost/latency it reports is a simulation estimate.

Note: the cache, spend counter and usage stats live in server memory, so they reset when the server restarts and are per instance on serverless hosts.

## Evaluation

| Measurement                                    | Result                                                             | How to read it                                                                  |
| ---------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| Routing accuracy, tuned benchmark (17 queries) | 17/17                                                              | Thresholds were tuned on these queries, so this is **not** an unbiased estimate |
| Dev set V1 (24 unseen queries) before fixes    | 17/24 (70.8%)                                                      | Exposed that medical/legal questions could be routed to the smallest model      |
| Dev set V1 after estimator fixes               | 24/24                                                              | Used for the fixes, so now a regression test                                    |
| Fresh set V2 (24 queries, not tuned on)        | 23/24 (95.8%)                                                      | Small sample written by the same author, so likely optimistic                   |
| **Real-model benchmark (30 queries, Groq)**    | _run `bun run bench:real` and paste `docs/real-benchmark.md` here_ | Measured; report whatever it shows, including accuracy differences              |
| Simulated latency vs fixed heavy pipeline      | 47.9% lower (1,017 ms vs 1,953 ms avg)                             | Simulation estimate                                                             |
| Simulated cost vs fixed heavy pipeline         | 49.6% lower                                                        | Simulation estimate                                                             |
| Escalation rate on benchmark                   | 5.9%                                                               | Simulation                                                                      |
| Measured router overhead                       | about 7.7 ms for all 17 benchmark queries                          | Real wall-clock time of the TypeScript engine                                   |

Real-mode safeguards: per-attempt timeout, retries only on 429/5xx/network errors with backoff, jitter and `retry-after`, request-size limit, PII masking, rate limiting, key never sent to the browser.

Known failure: a design-and-prove protocol question was routed HARD → MODERATE in V2. Not yet covered: broader independent query sets and real-model quality scoring.
"Accuracy" here means the router picked the expected tier, not that an answer was correct.

## Judging criteria alignment

| Criterion                    | Where it is addressed                                                                                                          |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Technical implementation     | Pure TS engine, real-model path with retries/timeouts, security layer, 105 automated tests, held-out and real-model evaluation |
| Innovation & originality     | Per-request model/tool graph, strictness slider, escalation ladder, risk-aware routing                                         |
| Problem solving & impact     | Targets the cost/latency waste of fixed pipelines; regulated-domain routing to verification                                    |
| User experience              | Landing page, interactive playground, 3D routing scene, voice, reports                                                         |
| Scalability & feasibility    | Stateless pure functions, cacheable results, production build targets an edge runtime                                          |
| Presentation & demonstration | `docs/SUBMISSION.md` has the demo script and form answers                                                                      |

## Project evolution

Prototyped in Python (Flask, local knowledge base); re-architected for this submission as a TypeScript web app with live APIs, documents, voice, security layer, 3D UI and automated tests.

## Third-party disclosure

TanStack Start, React 19, Vite, Tailwind CSS v4, Radix UI, lucide-react, three.js, @react-three/fiber, @react-three/drei, pdfjs-dist, jsPDF, Vitest, Testing Library.
Public APIs (keyless, free): Open-Meteo (weather, air quality), ExchangeRate-API, Wikipedia REST, CoinGecko, Hacker News, OpenAlex (scientific papers), Free Dictionary API, USGS (earthquakes), Where the ISS at?, Hugging Face (model catalogue), Open Library (books).
Hosted AI providers (optional free tier on `/real` and Copilot): Groq (`openai/gpt-oss-20b` / `openai/gpt-oss-120b`), Google Gemini (`gemini-2.5-flash-lite` / `gemini-2.5-flash`), or OpenRouter (`:free` Llama tiers), subject to each provider's terms.
Browser Web Speech API (SpeechRecognition / speechSynthesis) for Copilot voice.
Lovable AI gateway (`@lovable.dev/ai-gateway`) for the `/live` voice page only.
Built with AI-assisted development (Lovable); I reviewed the code and can explain all logic.

## License

Copyright (c) 2026 Mohit. All rights reserved. Source-available for evaluation of this SNH'26 submission; see [LICENSE](LICENSE). Third-party components keep their own licenses ([NOTICE.md](NOTICE.md)).
