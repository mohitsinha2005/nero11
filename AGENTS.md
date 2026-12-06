<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.

<!-- LOVABLE:END -->

## NeuroRoute

- Routing logic lives in pure TS at src/lib/neuroroute/engine.ts (no React/three); UI only renders its results. Why: testable, shared by landing benchmark and playground.
- The playground and landing benchmark use the local simulation engine (no LLM). The real-model path is src/lib/neuroroute/real.ts, served by src/lib/real-relay.server.ts at /api/route (never answers 502/504, which the hosting proxy replaces with HTML; Groq, key server-side only, with timeouts, retries, rate limit, response cache and a daily spend cap). The Copilot uses it when GROQ_API_KEY is set and otherwise runs in an honest local mode that never invents answers. Why: keep simulated and measured numbers clearly separate.
- Never present simulated figures as measured. Claims in the README come from docs/real-benchmark.md (measured) or are labelled simulation. Why: fabricated results are grounds for disqualification.
- The home page top section uses the pure-SVG src/components/neuro/PipelineDiagram.tsx and the site backdrop is still CSS (no 3D); the remaining 3D scenes (RoutingScene, IntroScene) stay React.lazy behind <ClientOnly>. Why: the user asked for a clean look, and three.js must not run during SSR.
- Tier routing rules are covered by src/test/neuroroute.test.ts; update it when thresholds change.
- Live data tools live in src/lib/live-apis.ts and call only keyless, CORS-enabled public APIs (browser, and server in real mode); the `LiveTool` union in engine.ts is the single list of routable tools, and each new one needs a detection rule there plus a branch in `liveAnswer`. Why: no backend or secrets needed, and the type keeps router and tools in sync; restcountries/frankfurter/Nager.Date dropped (no CORS redirect / no India data).
- Input security (redaction, payload blocking, rate limit) is pure TS in src/lib/neuroroute/security.ts, tested in src/test/security.test.ts; HTTP security headers are added in src/server.ts. Why: one shared layer for playground and /security demo.
- Landing "Live routing" 3D scene (src/components/neuro/RoutingScene.tsx) is lazy + ClientOnly; lane packet periods mirror the brief's 120 ms / 600 ms / 2.5 s tiers. Why: visualises the required architecture directly.
- Document extraction stays in browser-invoked dynamic imports; pure document helpers scan full extracted text and return source excerpts without executing uploaded code. Why: real document context without a server or unsafe execution.
- Voice input/output uses browser speech recognition and synthesis with permission and compatibility states; transcribed speech routes as text. Why: avoid claiming a model-based audio processor ran when the browser provided the transcript.
- Cache keys include modality and document contents, and comparisons are labelled simulation estimates. Why: avoid cross-input cache collisions and misleading benchmark claims.
- Before pushing: run `npm run lint`, `npm test` and `npx tsc --noEmit`. Cache, spend counter and usage stats are in server memory (reset on restart).
- 3D scenes read their colours from CSS tokens through src/components/neuro/scene-colors.ts and follow the shared pause control (`neuroroute:motion` window event, set by AmbientBackground). Why: one palette and one motion switch for every scene.
- Text inside 3D scenes uses src/components/neuro/SceneLabel.tsx (sprite text), never drei `<Html>`. Why: Html overlays threw a removeChild error when leaving the page.
- The home-page intro (src/components/neuro/IntroScreen.tsx) plays once per page load via a module flag, not browser storage. Why: reading storage before hydration would flash the intro or cause a hydration mismatch.
- Playground panels use the `glass-panel` utility and the replay stepper in src/components/neuro/RouteProgress.tsx; new animations get a `prefers-reduced-motion` override in src/styles.css. Why: one panel style and one motion policy.
- Tier colours are fixed across the app: EASY `accent`, MODERATE `primary`, HARD `highlight`, HIGH_RISK `rose`. Why: one colour language for cards, badges and scenes.
- Playbook cards (src/components/neuro/Playbooks.tsx) show tier, budget and confidence target computed by `estimate()`, never hand-written. Why: the cards must not claim a route the engine does not take.
- The intro flight (src/components/neuro/IntroScene.tsx) is lazy + ClientOnly and is not mounted under reduced motion. Why: three.js must not run during SSR, and the flight is pure motion.
- Real-model ids, prices and per-model request extras (reasoning effort, token reserve for thinking) live only in `REAL_MODELS` in src/lib/neuroroute/real.ts. Why: Groq retires models, and reasoning models spend the output budget on thinking unless it is reserved.
- `callModel` retries once in JSON mode when the provider rejects a reply with `tool_use_failed`. Why: gpt-oss models sometimes answer in a tool-call shape, which Groq returns as HTTP 400.
- Neron's persona and tone live in `NERON_PERSONA` in src/lib/neuroroute/real.ts and apply only to conversation (`voice`) calls. Why: benchmark runs must keep the short, neutral prompt so measured numbers stay comparable.
