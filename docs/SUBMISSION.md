# Submission kit (copy into the SNH'26 form)

**Live Demo / Website:** [https://neuroroute07.netlify.app](https://neuroroute07.netlify.app)  
**Track:** AI · **Problem:** SNH-AI-02 NeuroRoute

## Pitch (30 seconds)

"Every AI feature has a running cost that grows with usage, yet most products send every request through the same big model. Cheap models can also be unsafe for medical, legal or financial questions. NeuroRoute plans a custom path for each request: it answers easy questions cheaply, uses tools and documents when needed, and sends risky ones to verification. On real models I measured X% lower cost and Y% lower latency at Z% accuracy" (fill X, Y, Z from `docs/real-benchmark.md`; never invent them).

## Claims to avoid

- "First/only router" (others exist; say "plans the whole path and treats risk as a routing signal").
- Any cost, latency or accuracy number that does not come from `docs/real-benchmark.md` or the README table.
- Customer or market statistics you have not sourced.

## Problem being addressed

AI systems usually send every input through one fixed heavy model. Easy questions waste compute and time; hard or high-risk questions may need retrieval, tools or verification that a fixed pipeline lacks.

## Target users

AI platform and MLOps teams, SaaS products with mixed query difficulty, and regulated domains (health, finance, legal).

## Proposed solution

An adaptive inference system that builds a custom path per request: cache check, complexity estimate, model/tool graph, execution, confidence check, then escalation or termination.

## Key features

Talking Copilot (free browser speech + Groq free tier, memory, live tools); per-request model/tool graph; 3-model escalation ladder; confidence scoring; strictness slider; semantic cache; cost/latency tracking and fixed-pipeline comparison; document upload; voice; live public APIs; security layer; reports; 3D visualisation.

## Technical implementation

Pure TypeScript engine (`src/lib/neuroroute/engine.ts`) rendered by a TanStack Start / React 19 app. Rule-based complexity estimator, tool nodes (symbolic math, retrieval, code rules, live APIs), confidence model, escalation controller, 105 automated tests, held-out routing evaluation.

## Technologies used

Browser Web Speech API (free, English). TanStack Start, React 19, Vite, Tailwind v4, Radix UI, three.js / R3F, pdfjs-dist, jsPDF, Vitest. Public APIs: Open-Meteo, ExchangeRate-API, Wikipedia, CoinGecko, Hacker News.

## AI / model / dataset details (disclose exactly this)

The playground's three NeuroRoute models are simulated tiers (deterministic constants). The `/real` page and `bun run bench:real` use real hosted models: Meta Llama 3.1 8B Instant and Llama 3.3 70B Versatile through the Groq API, with measured latency, token-based cost and scored accuracy. The `/live` voice page uses hosted models via the Lovable AI gateway. No training dataset; evaluation sets are hand-written (routing: benchmark 17 queries, held-out V1 and V2, 24 each; real-model benchmark: 30 queries in `data/real-eval.json`). Built with AI-assisted development (Lovable).

## Potential impact

Shows how routing can cut compute on easy traffic while sending high-risk requests to verification. Quote only numbers from `docs/real-benchmark.md` (measured) and the README's Evaluation table; keep the word "simulated" next to any playground figure.

## 3-minute demo script

1. (20 s) Problem: one big model for everything.
2. (30 s) Landing page 3D routing scene: three lanes at 120 ms, 600 ms, 2.5 s.
3. (30 s) Playground, easy query: small model, tiny cost.
4. (30 s) Math query: symbolic tool solves it exactly.
5. (30 s) Medical query: routed to HIGH_RISK with verification.
6. (20 s) Raise the strictness slider and show escalation.
7. (15 s) Upload a document and ask about it.
8. (40 s) `/real` page: run one request on real models, show measured latency and cost for adaptive versus the fixed pipeline, then the benchmark table.
9. (45 s) Copilot: click the floating button, turn on Conversation mode, ask "What is the weather in Delhi?", then "and in Mumbai?" (memory and live data), then a medical question (high-risk route, "Why" line).
10. (30 s) Playground: run a real-world scenario (healthcare triage), show PII masking, then give feedback and show the policy calibrating.
11. (20 s) `/impact` page: enter a monthly volume and show the projected saving and the quality check.
12. (10 s) Say "playground numbers are simulated; /real numbers are measured". Mention the 105 tests.

## Questions judges may ask

- _Are the models real?_ In `/real` yes (Llama via Groq, measured); the playground tiers are simulated and labelled as such.
- _How do you know routing is accurate?_ 17/17 on the tuned suite is not unbiased; on fresh queries it was 23/24, a small sample.
- _What did you improve after testing?_ Medical and legal questions were reaching the smallest model; fixed with risk vocabulary and re-tested.
- _Next step?_ Larger independent evaluation sets, a different-family verifier, and learning the router from escalation outcomes.
